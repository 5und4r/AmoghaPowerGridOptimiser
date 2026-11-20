"""Unit & Integration Tests for AMOGHA Phase 5 Backend Server & Dual-Tier XAI.

Covers:
  - AttributionExplainer: 7-D mathematical decision feature attributions.
  - LLMReasoningEngine: Groq/Gemini client protocols and analytical rule fallbacks.
  - FastAPI Endpoints:
      - /api/status (Health, developer info, model checkpoint verification)
      - /api/market/day/{day_idx} (96 15-min intervals & metrics)
      - /api/forecast/{day_idx} (24-step probabilistic quantiles P10, P50, P90)
      - /api/simulate/day/{day_idx} (Digital twin simulation across all policy modes + Chaos)
      - /api/step (Interactive single-step advancement)
      - /api/benchmark/{day_idx} (Triangulated evaluation vs HiGHS MILP ceiling)
      - /api/explain (Decision rationale & waterfall payload)

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import unittest
from typing import Any, Dict

import numpy as np

from src.xai.explainability import (
    AttributionExplainer,
    LLMReasoningEngine,
    DecisionExplanation,
    WaterfallFeature,
)
from server.main import (
    app,
    get_system_status,
    get_market_day,
    get_quantile_forecast,
    simulate_day,
    execute_step,
    get_benchmark_triangulation,
    explain_decision,
    load_application_resources,
    SimulationRequest,
    StepRequest,
    ExplainRequest,
    ChaosConfig,
    state,
)
from fastapi import HTTPException


class TestXAIExplainability(unittest.TestCase):
    """Test suite for mathematical attribution and reasoning engine."""

    def setUp(self):
        self.explainer = AttributionExplainer(baseline_price=45.0, baseline_reg=15.0)
        self.engine = LLMReasoningEngine()

    def test_attribution_computes_all_7_dimensions(self):
        telemetry = {
            "spot_price": 125.0,
            "reg_price": 25.0,
            "solar_gen": 2.1,
            "soc": 0.70,
            "ambient_temp_c": 32.0,
            "battery_temp_c": 38.0,
            "step_degradation_cost": 4.50,
            "step_hvac_cost": 1.20,
            "lookahead_prices": [130.0, 140.0, 135.0, 110.0],
        }
        action = [0.85, 0.15]
        waterfall = self.explainer.compute_attribution(telemetry, action)

        self.assertEqual(len(waterfall), 7)
        keys = {w.feature_key for w in waterfall}
        expected_keys = {
            "spot_price_signal",
            "solar_soaking",
            "soc_headroom",
            "ancillary_reserve",
            "degradation_wear",
            "thermal_parasitic",
            "forecast_trend",
        }
        self.assertEqual(keys, expected_keys)

        # Check sorted by descending absolute magnitude
        magnitudes = [abs(w.attribution) for w in waterfall]
        self.assertEqual(magnitudes, sorted(magnitudes, reverse=True))

    def test_analytical_engine_discharging_rationale(self):
        telemetry = {
            "spot_price": 180.0,
            "reg_price": 12.0,
            "solar_gen": 0.0,
            "soc": 0.85,
            "step_spot_revenue": 112.50,
            "step_degradation_cost": 3.80,
            "battery_temp_c": 26.0,
        }
        exp = self.engine.explain(telemetry, [0.90, 0.10], force_tier="analytical_engine")
        self.assertIn("Discharging", exp.summary)
        self.assertIn("180.00", exp.summary)
        self.assertEqual(exp.tier_used, "analytical_engine")
        self.assertGreater(len(exp.waterfall), 0)

    def test_analytical_engine_charging_solar_soak_rationale(self):
        telemetry = {
            "spot_price": 15.0,
            "reg_price": 8.0,
            "solar_gen": 2.3,
            "soc": 0.35,
            "step_spot_revenue": -9.38,
            "step_degradation_cost": 1.50,
            "battery_temp_c": 24.5,
        }
        exp = self.engine.explain(telemetry, [-0.80, 0.20], force_tier="analytical_engine")
        self.assertIn("Charging", exp.summary)
        self.assertIn("solar", exp.summary.lower())
        self.assertEqual(exp.tier_used, "analytical_engine")

    def test_cache_memoization_performance(self):
        telemetry = {"spot_price": 50.0, "soc": 0.50, "solar_gen": 1.0}
        action = [0.0, 0.5]

        # First call: populates cache
        exp1 = self.engine.explain(telemetry, action, force_tier="analytical_engine")

        # Second call: served from cache
        exp2 = self.engine.explain(telemetry, action)
        self.assertEqual(exp2.tier_used, "cache")
        self.assertLess(exp2.latency_ms, 20.0)


class TestFastAPIServer(unittest.TestCase):
    """Test suite for FastAPI REST endpoints and simulation engines."""

    @classmethod
    def setUpClass(cls):
        load_application_resources()

    def test_get_system_status(self):
        status = get_system_status()
        self.assertEqual(status["status"], "online")
        self.assertEqual(status["developer"], "Sundara Raaman KS")
        self.assertEqual(status["register_no"], "2648546")
        self.assertTrue(status["dataset_loaded"])
        self.assertEqual(status["total_days"], 365)
        self.assertIn("hardware_config", status)
        self.assertEqual(status["hardware_config"]["capacity_mwh"], 10.0)
        self.assertEqual(status["hardware_config"]["max_power_mw"], 2.5)

    def test_get_market_day_valid(self):
        day = get_market_day(day_idx=15)
        self.assertEqual(day["day_idx"], 15)
        self.assertEqual(len(day["intervals"]), 96)
        self.assertIn("mean_spot_price", day)
        self.assertIn("total_solar_mwh", day)

        step_0 = day["intervals"][0]
        self.assertEqual(step_0["step"], 0)
        self.assertEqual(step_0["hour"], 0.0)
        self.assertIn("spot_price", step_0)
        self.assertIn("reg_price", step_0)

    def test_get_market_day_out_of_bounds(self):
        with self.assertRaises(HTTPException) as ctx:
            get_market_day(day_idx=400)
        self.assertEqual(ctx.exception.status_code, 400)

    def test_get_quantile_forecast_24_steps(self):
        fc = get_quantile_forecast(day_idx=25)
        self.assertEqual(fc["day_idx"], 25)
        self.assertEqual(len(fc["forecast"]), 24)

        for step in fc["forecast"]:
            self.assertIn("spot_p10", step)
            self.assertIn("spot_p50", step)
            self.assertIn("spot_p90", step)
            self.assertIn("solar_p10", step)
            self.assertIn("solar_p50", step)
            self.assertIn("solar_p90", step)
            self.assertGreaterEqual(step["solar_p10"], 0.0)

    def test_simulate_day_heuristic_dynamic(self):
        req = SimulationRequest(mode="heuristic_dynamic", initial_soc=0.50)
        res = simulate_day(day_idx=5, req=req)

        self.assertIn("summary", res)
        self.assertIn("trajectory", res)
        self.assertEqual(len(res["trajectory"]), 96)
        self.assertEqual(res["summary"]["mode"], "heuristic_dynamic")
        self.assertGreaterEqual(res["summary"]["final_soc"], 0.05)
        self.assertLessEqual(res["summary"]["final_soc"], 0.95)

    def test_simulate_day_sac_policy(self):
        req = SimulationRequest(mode="sac", initial_soc=0.50)
        res = simulate_day(day_idx=5, req=req)

        self.assertEqual(len(res["trajectory"]), 96)
        self.assertEqual(res["summary"]["mode"], "sac")
        self.assertIn("cumulative_profit", res["trajectory"][-1])

    def test_simulate_day_with_chaos_injection(self):
        chaos = ChaosConfig(price_multiplier=2.5, solar_multiplier=0.1, temp_offset_c=10.0)
        req = SimulationRequest(mode="heuristic_fixed", chaos=chaos)
        res = simulate_day(day_idx=5, req=req)

        # Ambient temps should reflect +10°C offset
        raw_day = state.market_df.iloc[5*96 : 6*96]
        expected_temp = float(raw_day["ambient_temp_c"].iloc[0]) + 10.0
        self.assertAlmostEqual(res["trajectory"][0]["ambient_temp_c"], expected_temp, places=1)

    def test_execute_single_step(self):
        req = StepRequest(
            step_idx=10,
            action=[1.0, 0.0],  # Full discharge
            current_soc=0.80,
            current_temp=25.0,
            day_idx=20,
        )
        step_res = execute_step(req)

        self.assertEqual(step_res["step_idx"], 10)
        self.assertLess(step_res["next_soc"], 0.80)  # SoC decreased
        self.assertGreater(step_res["actual_power_mw"], 0.0)
        self.assertIn("explanation", step_res)
        self.assertIn("summary", step_res["explanation"])

    def test_benchmark_triangulation_endpoint(self):
        bench = get_benchmark_triangulation(day_idx=12)

        self.assertIn("milp", bench)
        self.assertIn("heuristic_dynamic", bench)
        self.assertIn("heuristic_fixed", bench)
        self.assertEqual(bench["milp"]["capture_rate_pct"], 100.0)

        # Mathematical property: MILP profit >= Heuristics profit
        milp_profit = bench["milp"]["net_profit"]
        dyn_profit = bench["heuristic_dynamic"]["net_profit"]
        fix_profit = bench["heuristic_fixed"]["net_profit"]
        self.assertGreaterEqual(milp_profit, dyn_profit - 1e-2)
        self.assertGreaterEqual(milp_profit, fix_profit - 1e-2)

    def test_explain_decision_endpoint(self):
        req = ExplainRequest(
            telemetry={
                "spot_price": 140.0,
                "reg_price": 20.0,
                "solar_gen": 1.5,
                "soc": 0.60,
                "battery_temp_c": 25.0,
                "ambient_temp_c": 22.0,
                "step_degradation_cost": 2.50,
            },
            action=[0.8, 0.2],
            force_tier="analytical_engine",
        )
        res = explain_decision(req)

        self.assertIn("summary", res)
        self.assertIn("primary_driver", res)
        self.assertIn("risk_assessment", res)
        self.assertEqual(res["tier_used"], "analytical_engine")
        self.assertEqual(len(res["waterfall"]), 7)


if __name__ == "__main__":
    unittest.main()
