"""Triangulated Benchmark Evaluator & Comparative Performance Engine.

Compares dispatch controllers against the theoretical 100% HiGHS MILP ceiling:
  - Rule-Based ToU Heuristics (Dynamic Percentile and Fixed Window)
  - Perfect-Foresight MILP (Upper Bound Ceiling)
  - Future RL Policy (Phase 4 SAC Agent)

Computes capture rates, financial ledgers, and operational wear ratios with
disk caching for high-speed UI retrieval.

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import time
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np
import pandas as pd

from src.benchmarks.milp_optimal import PerfectForesightMILP
from src.benchmarks.rule_based import RuleBasedArbitrageur
from src.environment.battery_env import BatteryArbitrageEnv
from src.utils.logger import get_logger

logger = get_logger("benchmarks.evaluator")


class BenchmarkEvaluator:
    """Evaluates and triangulates policies against the HiGHS MILP ceiling."""

    def __init__(
        self,
        capacity_mwh: float = 10.0,
        max_power_mw: float = 2.5,
        enforce_cyclic_neutrality: bool = False,
        cache_dir: Optional[Path] = None,
    ):
        self.capacity_mwh = capacity_mwh
        self.max_power_mw = max_power_mw
        self.milp_solver = PerfectForesightMILP(
            capacity_mwh=capacity_mwh,
            max_power_mw=max_power_mw,
            enforce_cyclic_neutrality=enforce_cyclic_neutrality,
            cache_dir=cache_dir,
        )
        self.dynamic_heuristic = RuleBasedArbitrageur(strategy="dynamic_percentile")
        self.fixed_heuristic = RuleBasedArbitrageur(strategy="fixed_window")

    def evaluate_day(
        self,
        day_df: pd.DataFrame,
        day_index: Optional[int] = None,
        use_cache: bool = True,
    ) -> Dict[str, Any]:
        """Run triangulated evaluation for a 96-step market day.

        Args:
            day_df: DataFrame containing at least 96 steps with 'spot_price' and 'reg_price'.
            day_index: Optional calendar day index (e.g. 15) for caching and identification.
            use_cache: Whether to use disk cache for MILP solutions.

        Returns:
            Dictionary with 'milp', 'heuristic_dynamic', 'heuristic_fixed', and comparative summary.
        """
        assert len(day_df) >= 96, f"day_df must have at least 96 intervals, got {len(day_df)}"

        spot_prices = day_df["spot_price"].values[:96].astype(np.float64)
        reg_prices = day_df["reg_price"].values[:96].astype(np.float64)

        day_id = str(day_index) if day_index is not None else None

        # 1. Solve or load MILP Upper Bound
        t0 = time.perf_counter()
        milp_res = self.milp_solver.solve(
            spot_prices=spot_prices,
            reg_prices=reg_prices,
            dt_hours=0.25,
            day_identifier=day_id,
            use_cache=use_cache,
        )
        milp_time = (time.perf_counter() - t0) * 1000.0

        # 2. Evaluate Dynamic Heuristic in Gym environment
        day_dict = {
            "spot_price": spot_prices,
            "reg_price": reg_prices,
            "solar_gen": day_df["solar_gen"].values[:96] if "solar_gen" in day_df.columns else np.zeros(96),
            "ambient_temp_c": day_df["ambient_temp_c"].values[:96] if "ambient_temp_c" in day_df.columns else np.full(96, 25.0),
            "hour": np.arange(96) * 0.25,
        }

        env = BatteryArbitrageEnv(
            market_data=day_dict,
            episode_length=96,
            dt_hours=0.25,
        )

        dyn_res = self.dynamic_heuristic.evaluate_episode(env)
        fix_res = self.fixed_heuristic.evaluate_episode(env)

        # 3. Compute Capture Rates (relative to theoretical ceiling)
        milp_profit = max(0.01, milp_res["net_profit"])
        dyn_capture = round((dyn_res["net_profit"] / milp_profit) * 100.0, 1)
        fix_capture = round((fix_res["net_profit"] / milp_profit) * 100.0, 1)

        summary = {
            "day_index": day_index,
            "milp_ceiling_profit": milp_res["net_profit"],
            "dynamic_heuristic_profit": dyn_res["net_profit"],
            "dynamic_capture_rate_pct": dyn_capture,
            "fixed_heuristic_profit": fix_res["net_profit"],
            "fixed_capture_rate_pct": fix_capture,
            "arbitrage_opportunity_gap": round(milp_res["net_profit"] - dyn_res["net_profit"], 2),
        }

        logger.info(
            "Benchmark Day %s: MILP Ceiling = $%.2f (100%%) | Dynamic ToU = $%.2f (%.1f%%) | Fixed ToU = $%.2f (%.1f%%)",
            day_index if day_index is not None else "custom",
            milp_res["net_profit"],
            dyn_res["net_profit"],
            dyn_capture,
            fix_res["net_profit"],
            fix_capture,
        )

        return {
            "day_index": day_index,
            "summary": summary,
            "milp": milp_res,
            "heuristic_dynamic": {**dyn_res, "capture_rate_pct": dyn_capture},
            "heuristic_fixed": {**fix_res, "capture_rate_pct": fix_capture},
        }
