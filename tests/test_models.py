"""Unit tests for Quantile Time-Series Forecaster and Continuous Soft Actor-Critic (SAC)."""

import os
import shutil
import unittest
from pathlib import Path

import numpy as np
import torch

from src.models.forecaster import QuantileTimeSeriesForecaster, PinballLoss
from src.models.rl_policy import SACAgent, ReplayBuffer


class TestDeepModels(unittest.TestCase):
    """Test suite for neural network forecaster and reinforcement learning policy."""

    @classmethod
    def setUpClass(cls):
        cls.test_checkpoint_dir = Path("models/test_checkpoints")
        cls.test_checkpoint_dir.mkdir(parents=True, exist_ok=True)

    @classmethod
    def tearDownClass(cls):
        if cls.test_checkpoint_dir.exists():
            shutil.rmtree(cls.test_checkpoint_dir)

    def test_pinball_loss_gradient(self):
        loss_fn = PinballLoss(quantiles=[0.10, 0.50, 0.90])
        pred = torch.randn(4, 12, 2, 3, requires_grad=True)
        target = torch.randn(4, 12, 2)

        loss = loss_fn(pred, target)
        self.assertGreater(loss.item(), 0.0)

        loss.backward()
        self.assertIsNotNone(pred.grad)
        self.assertEqual(pred.grad.shape, pred.shape)

    def test_quantile_forecaster_forward_shape(self):
        model = QuantileTimeSeriesForecaster(
            input_dim=6,
            hidden_dim=32,
            lookback_steps=24,
            horizon_steps=12,
            target_dim=2,
            quantiles=[0.10, 0.50, 0.90],
        )
        x = torch.randn(4, 24, 6)
        out = model(x)
        # Expected shape: (Batch=4, Horizon=12, Targets=2, Quantiles=3)
        self.assertEqual(out.shape, (4, 12, 2, 3))

    def test_forecaster_predict_quantiles_numpy(self):
        model = QuantileTimeSeriesForecaster(
            input_dim=6,
            hidden_dim=32,
            lookback_steps=24,
            horizon_steps=12,
        )
        x_np = np.random.randn(24, 6).astype(np.float32)
        preds = model.predict_quantiles(x_np)

        self.assertIn("price_p10", preds)
        self.assertIn("price_p50", preds)
        self.assertIn("price_p90", preds)
        self.assertIn("solar_p10", preds)
        self.assertIn("solar_p50", preds)
        self.assertIn("solar_p90", preds)
        self.assertEqual(len(preds["price_p50"]), 12)
        self.assertEqual(len(preds["solar_p50"]), 12)

    def test_sac_agent_action_bounds_and_constraints(self):
        obs_dim = 7 + (2 * 24)  # 55 features
        agent = SACAgent(obs_dim=obs_dim, action_dim=2)
        dummy_obs = np.random.randn(obs_dim).astype(np.float32)

        # Test stochastic action
        action_stoch = agent.select_action(dummy_obs, evaluate=False)
        self.assertEqual(len(action_stoch), 2)
        self.assertTrue(-1.0001 <= action_stoch[0] <= 1.0001)
        self.assertTrue(-0.0001 <= action_stoch[1] <= 1.0001)
        # Inverter constraint check: |dispatch| + reserve <= 1.0
        self.assertLessEqual(abs(action_stoch[0]) + action_stoch[1], 1.0001)

        # Test deterministic evaluation action
        action_det = agent.select_action(dummy_obs, evaluate=True)
        self.assertEqual(len(action_det), 2)
        self.assertLessEqual(abs(action_det[0]) + action_det[1], 1.0001)

    def test_sac_replay_and_update_step(self):
        obs_dim = 10
        agent = SACAgent(obs_dim=obs_dim, action_dim=2)

        # Populate buffer with dummy transitions
        for _ in range(40):
            s = np.random.randn(obs_dim).astype(np.float32)
            a = np.array([0.4, 0.3], dtype=np.float32)
            r = 1.5
            s_next = np.random.randn(obs_dim).astype(np.float32)
            agent.replay_buffer.push(s, a, r, s_next, False)

        metrics = agent.update_parameters(batch_size=16)
        self.assertIn("critic_loss", metrics)
        self.assertIn("actor_loss", metrics)
        self.assertIn("alpha", metrics)
        self.assertIsInstance(metrics["critic_loss"], float)
        self.assertIsInstance(metrics["actor_loss"], float)

    def test_sac_checkpoint_save_and_load(self):
        obs_dim = 10
        agent1 = SACAgent(obs_dim=obs_dim, action_dim=2)
        ckpt_path = str(self.test_checkpoint_dir / "test_sac.pt")

        agent1.save(ckpt_path)
        self.assertTrue(os.path.exists(ckpt_path))

        agent2 = SACAgent(obs_dim=obs_dim, action_dim=2)
        agent2.load(ckpt_path)

        dummy_s = np.random.randn(obs_dim).astype(np.float32)
        act1 = agent1.select_action(dummy_s, evaluate=True)
        act2 = agent2.select_action(dummy_s, evaluate=True)
        np.testing.assert_allclose(act1, act2, atol=1e-5)


if __name__ == "__main__":
    unittest.main()
