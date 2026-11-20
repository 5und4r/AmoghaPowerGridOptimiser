"""Continuous Soft Actor-Critic (SAC) Reinforcement Learning Policy.

Implements the Decision Brain (ANN #2) for autonomous 2D power dispatch
and frequency regulation reserve co-optimization:
  - Squashed Gaussian Actor: Dispatches active power a_dispatch in [-1, 1]
    and allocates reserve headroom a_reserve in [0, 1].
  - Clipped Double Q-Learning (Twin Critics): Eliminates overestimation bias
    via min(Q1, Q2) during extreme peaker price surges.
  - Automatic Entropy Temperature Auto-Tuning (alpha): Dynamically balances
    exploration vs revenue harvesting.
  - Polyak Soft Target Updates: tau = 0.005.
  - Experience Replay Buffer: Off-policy transition memory.

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.optim as optim
from torch.distributions import Normal

from src.utils.logger import get_logger

logger = get_logger("models.rl_policy")


# ---------------------------------------------------------------------------
# Experience Replay Buffer
# ---------------------------------------------------------------------------

class ReplayBuffer:
    """Off-policy experience replay memory."""

    def __init__(self, capacity: int = 100_000):
        self.capacity = capacity
        self.buffer: List[Tuple[np.ndarray, np.ndarray, float, np.ndarray, bool]] = []
        self.position = 0

    def push(
        self,
        state: np.ndarray,
        action: np.ndarray,
        reward: float,
        next_state: np.ndarray,
        done: bool,
    ) -> None:
        """Store a transition tuple in memory."""
        transition = (
            np.asarray(state, dtype=np.float32),
            np.asarray(action, dtype=np.float32),
            float(reward),
            np.asarray(next_state, dtype=np.float32),
            bool(done),
        )
        if len(self.buffer) < self.capacity:
            self.buffer.append(transition)
        else:
            self.buffer[self.position] = transition
        self.position = (self.position + 1) % self.capacity

    def sample(
        self,
        batch_size: int,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        """Sample a uniform mini-batch of transitions."""
        indices = np.random.choice(len(self.buffer), batch_size, replace=False)
        states, actions, rewards, next_states, dones = zip(*[self.buffer[idx] for idx in indices])

        return (
            torch.tensor(np.array(states), dtype=torch.float32),
            torch.tensor(np.array(actions), dtype=torch.float32),
            torch.tensor(np.array(rewards), dtype=torch.float32).unsqueeze(1),
            torch.tensor(np.array(next_states), dtype=torch.float32),
            torch.tensor(np.array(dones), dtype=torch.float32).unsqueeze(1),
        )

    def __len__(self) -> int:
        return len(self.buffer)


# ---------------------------------------------------------------------------
# Neural Network Architectures: Actor & Twin Critic
# ---------------------------------------------------------------------------

class GaussianActor(nn.Module):
    """Gaussian Policy Network outputting continuous 2D actions."""

    def __init__(
        self,
        obs_dim: int,
        action_dim: int = 2,
        hidden_dims: List[int] = [128, 128],
        log_std_min: float = -20.0,
        log_std_max: float = 2.0,
    ):
        super().__init__()
        self.log_std_min = log_std_min
        self.log_std_max = log_std_max

        layers = []
        in_dim = obs_dim
        for h_dim in hidden_dims:
            layers.append(nn.Linear(in_dim, h_dim))
            layers.append(nn.LayerNorm(h_dim))
            layers.append(nn.ReLU())
            in_dim = h_dim
        self.backbone = nn.Sequential(*layers)

        self.mean_layer = nn.Linear(in_dim, action_dim)
        self.log_std_layer = nn.Linear(in_dim, action_dim)

    def forward(self, state: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        features = self.backbone(state)
        mean = self.mean_layer(features)
        log_std = self.log_std_layer(features)
        log_std = torch.clamp(log_std, self.log_std_min, self.log_std_max)
        return mean, log_std

    def sample(
        self,
        state: torch.Tensor,
        deterministic: bool = False,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        """Sample actions using the reparameterization trick and squashed tanh."""
        mean, log_std = self.forward(state)
        std = log_std.exp()
        normal = Normal(mean, std)

        if deterministic:
            raw_action = mean
        else:
            raw_action = normal.rsample()

        # Action 0: dispatch in [-1, 1] via tanh
        a0 = torch.tanh(raw_action[..., 0:1])
        # Action 1: reserve in [0, 1] via sigmoid or (1 + tanh)/2
        a1 = 0.5 * (torch.tanh(raw_action[..., 1:2]) + 1.0)
        action = torch.cat([a0, a1], dim=-1)

        # Enforce physical inverter constraint: |a0| + a1 <= 1.0
        tot = torch.abs(a0) + a1
        scale = torch.clamp(tot, min=1.0)
        action = action / scale

        # Log-probability calculation with tanh squashing correction
        log_prob = normal.log_prob(raw_action)
        # Jacobian determinant penalty: log(1 - tanh^2(u) + 1e-6)
        correction_0 = torch.log(1.0 - a0.pow(2) + 1e-6)
        # For a1 = 0.5*(tanh(u) + 1): d(a1)/du = 0.5*(1 - tanh^2(u))
        correction_1 = torch.log(0.5 * (1.0 - torch.tanh(raw_action[..., 1:2]).pow(2)) + 1e-6)
        log_prob = log_prob - torch.cat([correction_0, correction_1], dim=-1)
        log_prob = log_prob.sum(dim=-1, keepdim=True)

        return action, log_prob


class TwinCritic(nn.Module):
    """Twin Q-Networks estimating long-term value: Q1(s, a) and Q2(s, a)."""

    def __init__(
        self,
        obs_dim: int,
        action_dim: int = 2,
        hidden_dims: List[int] = [128, 128],
    ):
        super().__init__()
        # Critic 1
        c1 = []
        in_dim = obs_dim + action_dim
        for h_dim in hidden_dims:
            c1.append(nn.Linear(in_dim, h_dim))
            c1.append(nn.LayerNorm(h_dim))
            c1.append(nn.ReLU())
            in_dim = h_dim
        c1.append(nn.Linear(in_dim, 1))
        self.q1_net = nn.Sequential(*c1)

        # Critic 2
        c2 = []
        in_dim = obs_dim + action_dim
        for h_dim in hidden_dims:
            c2.append(nn.Linear(in_dim, h_dim))
            c2.append(nn.LayerNorm(h_dim))
            c2.append(nn.ReLU())
            in_dim = h_dim
        c2.append(nn.Linear(in_dim, 1))
        self.q2_net = nn.Sequential(*c2)

    def forward(
        self,
        state: torch.Tensor,
        action: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        sa = torch.cat([state, action], dim=-1)
        return self.q1_net(sa), self.q2_net(sa)

    def q1(self, state: torch.Tensor, action: torch.Tensor) -> torch.Tensor:
        sa = torch.cat([state, action], dim=-1)
        return self.q1_net(sa)


# ---------------------------------------------------------------------------
# Continuous Soft Actor-Critic (SAC) Agent
# ---------------------------------------------------------------------------

class SACAgent:
    """Soft Actor-Critic agent for continuous BESS dispatch & reserve bidding."""

    def __init__(
        self,
        obs_dim: int,
        action_dim: int = 2,
        actor_lr: float = 3e-4,
        critic_lr: float = 3e-4,
        alpha_lr: float = 3e-4,
        gamma: float = 0.99,
        tau: float = 0.005,
        target_entropy: Optional[float] = None,
        auto_tune_alpha: bool = True,
        initial_alpha: float = 0.2,
        buffer_size: int = 100_000,
        batch_size: int = 64,
        device: str = "cpu",
        **kwargs,
    ):
        self.obs_dim = obs_dim
        self.action_dim = action_dim
        self.gamma = gamma
        self.tau = tau
        self.batch_size = batch_size
        self.device = torch.device(device)
        self.auto_tune_alpha = auto_tune_alpha

        # Networks
        self.actor = GaussianActor(obs_dim, action_dim).to(self.device)
        self.critic = TwinCritic(obs_dim, action_dim).to(self.device)
        self.critic_target = TwinCritic(obs_dim, action_dim).to(self.device)
        self.critic_target.load_state_dict(self.critic.state_dict())

        # Optimizers
        self.actor_optimizer = optim.Adam(self.actor.parameters(), lr=actor_lr)
        self.critic_optimizer = optim.Adam(self.critic.parameters(), lr=critic_lr)

        # Entropy temperature (alpha)
        self.target_entropy = target_entropy if target_entropy is not None else -float(action_dim)
        if self.auto_tune_alpha:
            self.log_alpha = torch.tensor(np.log(initial_alpha), requires_grad=True, device=self.device)
            self.alpha_optimizer = optim.Adam([self.log_alpha], lr=alpha_lr)
        else:
            self.alpha = initial_alpha

        # Transition memory
        self.replay_buffer = ReplayBuffer(capacity=buffer_size)

    @property
    def current_alpha(self) -> float:
        if self.auto_tune_alpha:
            return float(self.log_alpha.exp().item())
        return self.alpha

    def select_action(
        self,
        state: np.ndarray,
        evaluate: bool = False,
    ) -> np.ndarray:
        """Select continuous action array [a_dispatch, a_reserve].

        Safe list conversion avoids NumPy 2.x C-API conflicts.
        """
        self.actor.eval()
        with torch.no_grad():
            s_tensor = torch.tensor(state, dtype=torch.float32, device=self.device).unsqueeze(0)
            action, _ = self.actor.sample(s_tensor, deterministic=evaluate)
            # Safe list conversion
            action_np = np.array(action[0].cpu().tolist(), dtype=np.float32)
        return action_np

    def update_parameters(self, batch_size: int = 64) -> Dict[str, float]:
        """Perform one gradient update step for Critics, Actor, and Alpha."""
        if len(self.replay_buffer) < batch_size:
            return {}

        self.actor.train()
        self.critic.train()

        states, actions, rewards, next_states, dones = self.replay_buffer.sample(batch_size)
        states = states.to(self.device)
        actions = actions.to(self.device)
        rewards = rewards.to(self.device)
        next_states = next_states.to(self.device)
        dones = dones.to(self.device)

        # -----------------------------------------------------------
        # 1. Update Twin Critics
        # -----------------------------------------------------------
        with torch.no_grad():
            next_actions, next_log_probs = self.actor.sample(next_states)
            target_q1, target_q2 = self.critic_target(next_states, next_actions)
            target_q = torch.min(target_q1, target_q2) - self.current_alpha * next_log_probs
            q_target = rewards + (1.0 - dones) * self.gamma * target_q

        curr_q1, curr_q2 = self.critic(states, actions)
        critic_loss = F.mse_loss(curr_q1, q_target) + F.mse_loss(curr_q2, q_target)

        self.critic_optimizer.zero_grad()
        critic_loss.backward()
        nn.utils.clip_grad_norm_(self.critic.parameters(), max_norm=1.0)
        self.critic_optimizer.step()

        # -----------------------------------------------------------
        # 2. Update Actor
        # -----------------------------------------------------------
        sampled_actions, log_probs = self.actor.sample(states)
        q1_pi, q2_pi = self.critic(states, sampled_actions)
        min_q_pi = torch.min(q1_pi, q2_pi)
        actor_loss = (self.current_alpha * log_probs - min_q_pi).mean()

        self.actor_optimizer.zero_grad()
        actor_loss.backward()
        nn.utils.clip_grad_norm_(self.actor.parameters(), max_norm=1.0)
        self.actor_optimizer.step()

        # -----------------------------------------------------------
        # 3. Update Entropy Temperature (Alpha)
        # -----------------------------------------------------------
        alpha_loss_val = 0.0
        if self.auto_tune_alpha:
            alpha_loss = -(self.log_alpha * (log_probs + self.target_entropy).detach()).mean()
            self.alpha_optimizer.zero_grad()
            alpha_loss.backward()
            self.alpha_optimizer.step()
            alpha_loss_val = float(alpha_loss.item())

        # -----------------------------------------------------------
        # 4. Polyak Soft Target Updates
        # -----------------------------------------------------------
        for param, target_param in zip(self.critic.parameters(), self.critic_target.parameters()):
            target_param.data.copy_(self.tau * param.data + (1.0 - self.tau) * target_param.data)

        return {
            "critic_loss": float(critic_loss.item()),
            "actor_loss": float(actor_loss.item()),
            "alpha": self.current_alpha,
            "alpha_loss": alpha_loss_val,
        }

    def save(self, filepath: str) -> None:
        """Save model checkpoints."""
        os.makedirs(os.path.dirname(filepath), exist_ok=True)
        torch.save({
            "actor": self.actor.state_dict(),
            "critic": self.critic.state_dict(),
            "critic_target": self.critic_target.state_dict(),
            "log_alpha": self.log_alpha if self.auto_tune_alpha else None,
        }, filepath)
        logger.info("Saved SAC policy checkpoint to %s", filepath)

    def load(self, filepath: str) -> None:
        """Load model checkpoints."""
        checkpoint = torch.load(filepath, map_location=self.device)
        self.actor.load_state_dict(checkpoint["actor"])
        self.critic.load_state_dict(checkpoint["critic"])
        self.critic_target.load_state_dict(checkpoint["critic_target"])
        if self.auto_tune_alpha and checkpoint.get("log_alpha") is not None:
            self.log_alpha.data.copy_(checkpoint["log_alpha"])
        logger.info("Loaded SAC policy checkpoint from %s", filepath)
