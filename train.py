"""Unified Training Execution Script for Forecaster & Reinforcement Learning Agent.

Executes:
  1. Data loading and feature engineering (caiso_solar_aligned.parquet).
  2. Multi-horizon Quantile Time-Series Forecaster training with Pinball Loss.
  3. Continuous Soft Actor-Critic (SAC) reinforcement learning policy training.
  4. Validation against the 100% HiGHS MILP theoretical benchmark ceiling.
  5. Checkpoint export to ``models/checkpoints/``.

Usage:
  python train.py --epochs 5 --timesteps 2500

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
import numpy as np
import pandas as pd
import torch

from src.data.ingestion import MarketDataIngestor
from src.data.preprocessor import MarketDataPreprocessor
from src.environment.battery_env import BatteryArbitrageEnv
from src.models.forecaster import QuantileTimeSeriesForecaster
from src.models.rl_policy import SACAgent
from src.benchmarks.evaluator import BenchmarkEvaluator
from src.utils.logger import get_logger

logger = get_logger("train")

CHECKPOINTS_DIR = Path("models/checkpoints")


def parse_args():
    parser = argparse.ArgumentParser(description="Train AMOGHA Forecaster and SAC Policy")
    parser.add_argument("--epochs", type=int, default=5, help="Epochs for forecaster training")
    parser.add_argument("--timesteps", type=int, default=1500, help="Total environment steps for SAC")
    parser.add_argument("--batch-size", type=int, default=64, help="Batch size for training")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    parser.add_argument(
        "--skip-forecaster",
        action="store_true",
        help="Skip forecaster training if checkpoint already exists",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    CHECKPOINTS_DIR.mkdir(parents=True, exist_ok=True)

    logger.info("=" * 70)
    logger.info("AMOGHA Phase 4: Probabilistic Forecaster & SAC Agent Training")
    logger.info("Developer: Sundara Raaman KS (2648546)")
    logger.info("=" * 70)

    # ---------------------------------------------------------------
    # 1. Data Ingestion & Preprocessing
    # ---------------------------------------------------------------
    logger.info("[1/4] Loading annual CAISO and NREL market records...")
    ingestor = MarketDataIngestor()
    raw_df = ingestor.get_or_create_dataset(min_days=365)

    preprocessor = MarketDataPreprocessor(lookback_steps=96, forecast_horizon=24)
    feat_df = preprocessor.engineer_features(raw_df)
    train_df, val_df, test_df = preprocessor.chronological_split(feat_df)

    logger.info(
        "Chronological splits: Train=%d, Val=%d, Test=%d intervals",
        len(train_df),
        len(val_df),
        len(test_df),
    )

    # ---------------------------------------------------------------
    # 2. Train Quantile Forecaster (ANN #1)
    # ---------------------------------------------------------------
    logger.info("[2/4] Training Quantile Time-Series Forecaster (Pinball Loss)...")
    X_train, Y_train = preprocessor.create_sliding_windows(train_df)
    X_val, Y_val = preprocessor.create_sliding_windows(val_df)

    forecaster = QuantileTimeSeriesForecaster(
        input_dim=X_train.shape[2],
        hidden_dim=64,
        lookback_steps=96,
        horizon_steps=24,
        target_dim=2,
        quantiles=[0.10, 0.50, 0.90],
    )

    fc_checkpoint = str(CHECKPOINTS_DIR / "forecaster.pt")
    if args.skip_forecaster and Path(fc_checkpoint).exists():
        logger.info("Forecaster checkpoint found at %s. Skipping retraining.", fc_checkpoint)
        forecaster.load_state_dict(torch.load(fc_checkpoint, map_location="cpu"))
    else:
        forecaster.fit_model(
            X_train=X_train,
            Y_train=Y_train,
            X_val=X_val,
            Y_val=Y_val,
            epochs=args.epochs,
            batch_size=args.batch_size,
            lr=0.001,
            checkpoint_path=fc_checkpoint,
        )

    # ---------------------------------------------------------------
    # 3. Train Soft Actor-Critic RL Policy (ANN #2)
    # ---------------------------------------------------------------
    logger.info("[3/4] Training Continuous SAC Policy in Digital Twin Environment...")
    env = BatteryArbitrageEnv(forecast_horizon=24, episode_length=96)
    obs_dim = env.observation_space.shape[0]

    agent = SACAgent(
        obs_dim=obs_dim,
        action_dim=2,
        actor_lr=3e-4,
        critic_lr=3e-4,
        batch_size=args.batch_size,
    )

    state, info = env.reset(seed=args.seed)
    episodes = 0
    ep_reward = 0.0

    for step in range(1, args.timesteps + 1):
        # Action selection
        if step < 200:
            # Warm-up random exploration
            action = env.action_space.sample()
        else:
            action = agent.select_action(state, evaluate=False)

        next_state, reward, terminated, truncated, info = env.step(action)
        done = terminated or truncated

        agent.replay_buffer.push(state, action, reward, next_state, done)
        state = next_state
        ep_reward += reward

        # Parameter gradient updates
        if step >= 200:
            agent.update_parameters(batch_size=args.batch_size)

        if done:
            episodes += 1
            if episodes % 5 == 0:
                logger.info(
                    "SAC Episode %d (Step %d/%d) | Reward: $%.2f | Net Profit: $%.2f | Wear: $%.2f",
                    episodes,
                    step,
                    args.timesteps,
                    ep_reward,
                    info["cumulative_reward"],
                    info["cumulative_degradation_cost"],
                )
            state, info = env.reset()
            ep_reward = 0.0

    sac_checkpoint = str(CHECKPOINTS_DIR / "sac_policy.pt")
    agent.save(sac_checkpoint)

    # ---------------------------------------------------------------
    # 4. Out-of-Sample Benchmark Triangulation vs HiGHS MILP
    # ---------------------------------------------------------------
    logger.info("[4/4] Evaluating Policy on Out-of-Sample Test Day vs HiGHS MILP...")
    evaluator = BenchmarkEvaluator()
    sample_test_day = test_df.iloc[:96].copy().reset_index(drop=True)
    bench_results = evaluator.evaluate_day(sample_test_day, day_index=300)

    # Run trained SAC agent on the same test day
    test_env = BatteryArbitrageEnv(
        market_data={
            "spot_price": sample_test_day["spot_price"].values,
            "reg_price": sample_test_day["reg_price"].values,
            "solar_gen": sample_test_day["solar_gen"].values,
            "ambient_temp_c": sample_test_day["ambient_temp_c"].values,
            "hour": np.arange(96) * 0.25,
        },
        episode_length=96,
    )
    s, inf = test_env.reset()
    done = False
    while not done:
        act = agent.select_action(s, evaluate=True)
        s, r, terminated, truncated, inf = test_env.step(act)
        done = terminated or truncated

    sac_profit = inf["cumulative_reward"]
    milp_profit = bench_results["milp"]["net_profit"]
    capture_rate = round((sac_profit / max(1.0, milp_profit)) * 100.0, 1)

    logger.info("=" * 70)
    logger.info("TRIANGULATED OUT-OF-SAMPLE TEST RESULTS (Day 300):")
    logger.info("  1. HiGHS MILP Ceiling (Upper Bound) : $%.2f (100.0%%)", milp_profit)
    logger.info("  2. Autonomous SAC Policy (Trained)   : $%.2f (%.1f%%)", sac_profit, capture_rate)
    logger.info("  3. Dynamic ToU Heuristic (Baseline)  : $%.2f (%.1f%%)", bench_results["heuristic_dynamic"]["net_profit"], bench_results["heuristic_dynamic"]["capture_rate_pct"])
    logger.info("  4. Fixed ToU Heuristic (Baseline)    : $%.2f (%.1f%%)", bench_results["heuristic_fixed"]["net_profit"], bench_results["heuristic_fixed"]["capture_rate_pct"])
    logger.info("=" * 70)
    logger.info("Phase 4 Training Complete. Artifacts saved in %s", CHECKPOINTS_DIR)


if __name__ == "__main__":
    main()
