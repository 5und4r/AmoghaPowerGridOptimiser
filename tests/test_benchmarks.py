"""Unit tests for Operations Research Benchmarks, HiGHS MILP, and Heuristics."""

import shutil
import unittest
from pathlib import Path
import numpy as np
import pandas as pd

from src.benchmarks.rule_based import RuleBasedArbitrageur
from src.benchmarks.milp_optimal import PerfectForesightMILP
from src.benchmarks.evaluator import BenchmarkEvaluator
from src.environment.battery_env import BatteryArbitrageEnv, generate_synthetic_day
from src.utils.logger import LOG_FILE, get_logger

logger = get_logger("tests.benchmarks")


class TestBenchmarks(unittest.TestCase):
    """Test suite for ToU Heuristic and HiGHS MILP perfect foresight benchmarks."""

    @classmethod
    def setUpClass(cls):
        cls.test_cache_dir = Path("data/benchmarks_test_cache")
        cls.test_cache_dir.mkdir(parents=True, exist_ok=True)
        cls.evaluator = BenchmarkEvaluator(cache_dir=cls.test_cache_dir)

        # Generate a standard synthetic test day
        day_data = generate_synthetic_day(steps=96, dt_hours=0.25, seed=42)
        cls.day_df = pd.DataFrame(day_data)

    @classmethod
    def tearDownClass(cls):
        if cls.test_cache_dir.exists():
            shutil.rmtree(cls.test_cache_dir)

    def test_rule_based_percentile_action_selection(self):
        rule = RuleBasedArbitrageur(strategy="dynamic_percentile")

        # Low price regime -> charge (-1.0), zero reserve
        action_low = rule.select_action(current_step=10, dt_hours=0.25, spot_price=15.0, soc=0.5, p25=25.0, p75=80.0)
        self.assertEqual(action_low[0], -1.0)
        self.assertEqual(action_low[1], 0.0)

        # High price regime -> discharge (1.0), zero reserve
        action_high = rule.select_action(current_step=76, dt_hours=0.25, spot_price=180.0, soc=0.8, p25=25.0, p75=80.0)
        self.assertEqual(action_high[0], 1.0)
        self.assertEqual(action_high[1], 0.0)

        # Intermediate price regime -> hold (0.0), full reserve (1.0)
        action_mid = rule.select_action(current_step=40, dt_hours=0.25, spot_price=45.0, soc=0.5, p25=25.0, p75=80.0)
        self.assertEqual(action_mid[0], 0.0)
        self.assertEqual(action_mid[1], 1.0)

    def test_fixed_window_action_selection(self):
        rule = RuleBasedArbitrageur(strategy="fixed_window")

        # 12:00 (step 48) is inside 11:00-15:00 charging window
        act_midday = rule.select_action(current_step=48, dt_hours=0.25, spot_price=50.0, soc=0.5)
        self.assertEqual(act_midday[0], -1.0)
        self.assertEqual(act_midday[1], 0.0)

        # 19:00 (step 76) is inside 18:00-21:00 discharging window
        act_evening = rule.select_action(current_step=76, dt_hours=0.25, spot_price=50.0, soc=0.5)
        self.assertEqual(act_evening[0], 1.0)
        self.assertEqual(act_evening[1], 0.0)

    def test_heuristic_episode_evaluation(self):
        env = BatteryArbitrageEnv(episode_length=96)
        rule = RuleBasedArbitrageur(strategy="dynamic_percentile")
        res = rule.evaluate_episode(env, seed=42)

        self.assertIn("net_profit", res)
        self.assertIn("spot_revenue", res)
        self.assertIn("reserve_revenue", res)
        self.assertIn("degradation_cost", res)
        self.assertEqual(len(res["frames"]), 96)

    def test_highs_milp_solver_optimality(self):
        milp = PerfectForesightMILP(enforce_cyclic_neutrality=True, cache_dir=self.test_cache_dir)
        spot_prices = self.day_df["spot_price"].values
        reg_prices = self.day_df["reg_price"].values

        res = milp.solve(spot_prices, reg_prices, dt_hours=0.25, use_cache=False)

        self.assertEqual(res["solver"], "HiGHS (scipy.optimize.milp)")
        self.assertIn("net_profit", res)
        self.assertEqual(res["capture_rate_pct"], 100.0)
        self.assertEqual(len(res["frames"]), 96)

        # Verify physical constraints on all 96 frames
        for frame in res["frames"]:
            actual_p = frame["actual_power_mw"]
            reserve_p = frame["reserve_committed_mw"]
            soc = frame["soc"]

            # Headroom limit: |P| + Reserve <= 2.5 MW
            self.assertLessEqual(abs(actual_p) + reserve_p, 2.5001)
            # SoC bounds: 0.05 <= SoC <= 0.95
            self.assertGreaterEqual(soc, 0.0499)
            self.assertLessEqual(soc, 0.9501)

        # Verify cyclic neutrality: final SoC >= initial SoC (0.50)
        self.assertGreaterEqual(res["final_soc"], 0.499)

    def test_milp_beats_or_matches_heuristic(self):
        """Mathematical theorem: Theoretical upper bound MILP >= Heuristic profit."""
        eval_res = self.evaluator.evaluate_day(self.day_df, day_index=999, use_cache=False)

        milp_profit = eval_res["milp"]["net_profit"]
        dyn_profit = eval_res["heuristic_dynamic"]["net_profit"]
        fix_profit = eval_res["heuristic_fixed"]["net_profit"]

        # MILP must achieve greater or equal profit than any heuristic
        self.assertGreaterEqual(milp_profit, dyn_profit)
        self.assertGreaterEqual(milp_profit, fix_profit)

        # Capture rate should be <= 100%
        self.assertLessEqual(eval_res["summary"]["dynamic_capture_rate_pct"], 100.0)

    def test_disk_caching_performance(self):
        """Second call with use_cache=True must hit disk cache in < 50ms."""
        import time

        milp = PerfectForesightMILP(cache_dir=self.test_cache_dir)
        spot = self.day_df["spot_price"].values
        reg = self.day_df["reg_price"].values

        # First run (computes and caches)
        res1 = milp.solve(spot, reg, day_identifier="test_day_1", use_cache=True)
        self.assertTrue((self.test_cache_dir / "milp_day_test_day_1.json").exists())

        # Second run (instant cache hit)
        t0 = time.perf_counter()
        res2 = milp.solve(spot, reg, day_identifier="test_day_1", use_cache=True)
        cache_time_ms = (time.perf_counter() - t0) * 1000.0

        self.assertLess(cache_time_ms, 50.0)
        self.assertEqual(res1["net_profit"], res2["net_profit"])
        self.assertEqual(res1["frames"], res2["frames"])

    def test_logging_infrastructure(self):
        """Verify that log entries are written to logs/amogha.log."""
        logger.info("Test logging message for Phase 3 verification.")
        self.assertTrue(LOG_FILE.exists())

        with open(LOG_FILE, "r", encoding="utf-8") as f:
            content = f.read()
        self.assertIn("Test logging message for Phase 3 verification.", content)


if __name__ == "__main__":
    unittest.main()
