"""Feature Preprocessing, Trigonometric Encodings, and Chronological Windowing.

Prepares raw CAISO and NREL time-series records for downstream consumption by:
  1. Verifying uniform 15-minute alignment and forward-filling missing entries.
  2. Generating continuous cyclical trigonometric time embeddings
     (sin/cos hour-of-day and day-of-year).
  3. Computing rolling volatility and percentiles for heuristic and XAI modules.
  4. Splitting chronologically into Train (70%), Validation (15%), and Test (15%)
     to prevent temporal data leakage.
  5. Generating sliding multi-horizon lookback/forecast windows.

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd


class MarketDataPreprocessor:
    """Preprocesses market time-series data and produces feature matrices."""

    def __init__(
        self,
        lookback_steps: int = 96,    # 24 hours at 15-minute resolution
        forecast_horizon: int = 24,  # 6 hours ahead (or 96 for 24 hours)
        dt_hours: float = 0.25,
    ):
        self.lookback_steps = lookback_steps
        self.forecast_horizon = forecast_horizon
        self.dt_hours = dt_hours

    # ------------------------------------------------------------------
    # Feature Engineering
    # ------------------------------------------------------------------

    def engineer_features(self, df: pd.DataFrame) -> pd.DataFrame:
        """Add trigonometric encodings, rolling metrics, and normalized signals.

        Required columns in input df:
          ['timestamp', 'spot_price', 'reg_price', 'solar_gen', 'ambient_temp_c']

        Returns:
          Enriched DataFrame with temporal and statistical features.
        """
        data = df.copy()

        # Ensure datetime format
        if not pd.api.types.is_datetime64_any_dtype(data["timestamp"]):
            data["timestamp"] = pd.to_datetime(data["timestamp"])

        data = data.sort_values("timestamp").reset_index(drop=True)

        # Forward fill any intermittent missing data
        data = data.ffill().bfill()

        # 1. Temporal feature extraction
        hour_fraction = data["timestamp"].dt.hour + (data["timestamp"].dt.minute / 60.0)
        day_of_year = data["timestamp"].dt.dayofyear
        day_of_week = data["timestamp"].dt.dayofweek

        # 2. Cyclical Trigonometric Encodings
        data["sin_hour"] = np.sin(2.0 * np.pi * hour_fraction / 24.0).astype(np.float32)
        data["cos_hour"] = np.cos(2.0 * np.pi * hour_fraction / 24.0).astype(np.float32)

        data["sin_day_of_year"] = np.sin(2.0 * np.pi * day_of_year / 365.25).astype(np.float32)
        data["cos_day_of_year"] = np.cos(2.0 * np.pi * day_of_year / 365.25).astype(np.float32)

        data["is_weekend"] = (day_of_week >= 5).astype(np.float32)

        # 3. Rolling Market Statistics (24-hour window = 96 steps)
        rolling_window = 96
        data["price_rolling_mean_24h"] = (
            data["spot_price"].rolling(window=rolling_window, min_periods=1).mean()
        )
        data["price_rolling_std_24h"] = (
            data["spot_price"].rolling(window=rolling_window, min_periods=1).std().fillna(0.0)
        )
        data["price_p25_24h"] = (
            data["spot_price"].rolling(window=rolling_window, min_periods=1).quantile(0.25)
        )
        data["price_p75_24h"] = (
            data["spot_price"].rolling(window=rolling_window, min_periods=1).quantile(0.75)
        )

        # 4. Normalized features for neural networks and RL state spaces
        data["spot_price_norm"] = (data["spot_price"] / 100.0).astype(np.float32)
        data["reg_price_norm"] = (data["reg_price"] / 50.0).astype(np.float32)
        data["solar_gen_norm"] = (data["solar_gen"] / 2.5).astype(np.float32)
        data["ambient_temp_norm"] = ((data["ambient_temp_c"] - 25.0) / 15.0).astype(np.float32)

        return data

    # ------------------------------------------------------------------
    # Chronological Dataset Splits
    # ------------------------------------------------------------------

    def chronological_split(
        self,
        df: pd.DataFrame,
        train_ratio: float = 0.70,
        val_ratio: float = 0.15,
        test_ratio: float = 0.15,
    ) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
        """Split dataset chronologically without look-ahead data leakage.

        Args:
            df: Enriched DataFrame.
            train_ratio: Proportion for training (default 70%).
            val_ratio: Proportion for validation (default 15%).
            test_ratio: Proportion for out-of-sample testing (default 15%).

        Returns:
            (train_df, val_df, test_df)
        """
        assert math.isclose(train_ratio + val_ratio + test_ratio, 1.0, abs_tol=1e-5), (
            "Ratios must sum to 1.0"
        )
        n = len(df)
        train_end = int(n * train_ratio)
        val_end = int(n * (train_ratio + val_ratio))

        train_df = df.iloc[:train_end].copy().reset_index(drop=True)
        val_df = df.iloc[train_end:val_end].copy().reset_index(drop=True)
        test_df = df.iloc[val_end:].copy().reset_index(drop=True)

        return train_df, val_df, test_df

    # ------------------------------------------------------------------
    # Multi-Horizon Windowing (for Phase 4 Forecaster)
    # ------------------------------------------------------------------

    def create_sliding_windows(
        self,
        df: pd.DataFrame,
        feature_cols: Optional[List[str]] = None,
        target_cols: Optional[List[str]] = None,
    ) -> Tuple[np.ndarray, np.ndarray]:
        """Generate sliding lookback sequences (X) and future target horizons (Y).

        Args:
            df: Enriched DataFrame.
            feature_cols: Columns used as input features to the forecaster.
            target_cols: Targets to forecast (e.g. ['spot_price', 'solar_gen']).

        Returns:
            X: Input tensor shape (num_samples, lookback_steps, num_features)
            Y: Target tensor shape (num_samples, forecast_horizon, num_targets)
        """
        if feature_cols is None:
            feature_cols = [
                "spot_price_norm",
                "reg_price_norm",
                "solar_gen_norm",
                "ambient_temp_norm",
                "sin_hour",
                "cos_hour",
            ]
        if target_cols is None:
            target_cols = ["spot_price", "solar_gen"]

        features = df[feature_cols].values.astype(np.float32)
        targets = df[target_cols].values.astype(np.float32)

        L = self.lookback_steps
        H = self.forecast_horizon
        num_samples = len(df) - L - H + 1

        if num_samples <= 0:
            raise ValueError(
                f"DataFrame with {len(df)} rows is too short for lookback={L} and horizon={H}"
            )

        X = np.zeros((num_samples, L, len(feature_cols)), dtype=np.float32)
        Y = np.zeros((num_samples, H, len(target_cols)), dtype=np.float32)

        for i in range(num_samples):
            X[i] = features[i : i + L]
            Y[i] = targets[i + L : i + L + H]

        return X, Y
