"""Unit tests for Data Ingestion, Aligned Caching, and Preprocessing Pipeline."""

import unittest
import numpy as np
import pandas as pd
from pathlib import Path

from src.data.ingestion import MarketDataIngestor
from src.data.preprocessor import MarketDataPreprocessor


class TestDataPipeline(unittest.TestCase):
    """Test suite for CAISO market data, NREL solar features, and preprocessing."""

    @classmethod
    def setUpClass(cls):
        cls.raw_dir = "data/raw_test"
        cls.proc_dir = "data/processed_test"
        cls.ingestor = MarketDataIngestor(
            raw_data_dir=cls.raw_dir,
            processed_data_dir=cls.proc_dir,
        )
        cls.preprocessor = MarketDataPreprocessor(
            lookback_steps=96,
            forecast_horizon=24,
            dt_hours=0.25,
        )

    @classmethod
    def tearDownClass(cls):
        # Clean up test directories
        import shutil
        for d in [cls.raw_dir, cls.proc_dir]:
            p = Path(d)
            if p.exists():
                shutil.rmtree(p)

    def test_annual_dataset_generation(self):
        # Generate 14 days for quick test
        df = self.ingestor.generate_annual_caiso_aligned_dataset(days=14, seed=42)
        expected_rows = 14 * 96
        self.assertEqual(len(df), expected_rows)

        # Check column presence
        expected_cols = ["timestamp", "spot_price", "reg_price", "solar_gen", "ambient_temp_c"]
        for col in expected_cols:
            self.assertIn(col, df.columns)

        # Solar bounds: 0 to 2.5 MW
        self.assertGreaterEqual(df["solar_gen"].min(), 0.0)
        self.assertLessEqual(df["solar_gen"].max(), 2.5001)

        # Ambient temp bounds: realistic desert range
        self.assertGreater(df["ambient_temp_c"].min(), -5.0)
        self.assertLess(df["ambient_temp_c"].max(), 55.0)

        # Spot prices: peaker spikes exist
        self.assertGreater(df["spot_price"].max(), 50.0)

    def test_caching_parquet_and_csv(self):
        # Test creating and reloading cached dataset
        df = self.ingestor.get_or_create_dataset(min_days=10, force_refresh=True)
        self.assertGreaterEqual(len(df), 10 * 96)

        parquet_file = Path(self.proc_dir) / "caiso_solar_aligned.parquet"
        csv_file = Path(self.proc_dir) / "caiso_solar_aligned.csv"
        self.assertTrue(parquet_file.exists())
        self.assertTrue(csv_file.exists())

        # Test reload from cache
        df_cached = self.ingestor.get_or_create_dataset(min_days=10, force_refresh=False)
        self.assertEqual(len(df), len(df_cached))

    def test_cyclical_trigonometric_encodings(self):
        df_raw = self.ingestor.generate_annual_caiso_aligned_dataset(days=7, seed=42)
        df_feat = self.preprocessor.engineer_features(df_raw)

        # Check sin/cos range [-1, 1]
        self.assertTrue(df_feat["sin_hour"].between(-1.0001, 1.0001).all())
        self.assertTrue(df_feat["cos_hour"].between(-1.0001, 1.0001).all())

        # Check circle identity: sin^2 + cos^2 = 1
        circle_norm = (df_feat["sin_hour"] ** 2) + (df_feat["cos_hour"] ** 2)
        np.testing.assert_allclose(circle_norm.values, 1.0, atol=1e-4)

        # Check 24h rolling features
        self.assertIn("price_rolling_mean_24h", df_feat.columns)
        self.assertIn("price_p25_24h", df_feat.columns)
        self.assertIn("price_p75_24h", df_feat.columns)

    def test_chronological_splits(self):
        df_raw = self.ingestor.generate_annual_caiso_aligned_dataset(days=30, seed=42)
        df_feat = self.preprocessor.engineer_features(df_raw)

        train_df, val_df, test_df = self.preprocessor.chronological_split(
            df_feat, train_ratio=0.70, val_ratio=0.15, test_ratio=0.15
        )

        total_rows = len(df_feat)
        self.assertEqual(len(train_df) + len(val_df) + len(test_df), total_rows)

        # Verify strict temporal ordering (no leakage)
        self.assertLess(train_df["timestamp"].max(), val_df["timestamp"].min())
        self.assertLess(val_df["timestamp"].max(), test_df["timestamp"].min())

    def test_sliding_window_shapes(self):
        df_raw = self.ingestor.generate_annual_caiso_aligned_dataset(days=10, seed=42)
        df_feat = self.preprocessor.engineer_features(df_raw)

        L = 48  # 12 hours lookback
        H = 12  # 3 hours forecast
        prep = MarketDataPreprocessor(lookback_steps=L, forecast_horizon=H)

        X, Y = prep.create_sliding_windows(df_feat)

        expected_samples = len(df_feat) - L - H + 1
        self.assertEqual(X.shape[0], expected_samples)
        self.assertEqual(X.shape[1], L)
        self.assertEqual(Y.shape[0], expected_samples)
        self.assertEqual(Y.shape[1], H)
        self.assertEqual(Y.shape[2], 2)  # spot_price and solar_gen


if __name__ == "__main__":
    unittest.main()
