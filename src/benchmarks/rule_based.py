"""Rule-Based Time-of-Use (ToU) Heuristic Arbitrageurs.

Provides deterministic baseline strategies:
  1. ``dynamic_percentile``: Charges when spot price is below the 25th percentile,
     discharges above the 75th percentile, and commits standby capacity to
     frequency regulation reserves during intermediate price regimes.
  2. ``fixed_window``: Standard industrial baseline charging during solar midday
     (11:00-15:00) and discharging during evening peaker hours (18:00-21:00).

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
import numpy as np
import pandas as pd

from src.utils.logger import get_logger

logger = get_logger("benchmarks.rule_based")


class RuleBasedArbitrageur:
    """Deterministic heuristic baseline controller for BESS arbitrage."""

    def __init__(
        self,
        strategy: str = "dynamic_percentile",
        charge_threshold_pct: float = 25.0,
        discharge_threshold_pct: float = 75.0,
        enable_reserves: bool = True,
    ):
        """
        Args:
            strategy: 'dynamic_percentile' or 'fixed_window'
            charge_threshold_pct: Lower percentile below which charging triggers.
            discharge_threshold_pct: Upper percentile above which discharging triggers.
            enable_reserves: Whether to commit idle headroom to frequency reserves.
        """
        self.strategy = strategy
        self.charge_pct = charge_threshold_pct
        self.discharge_pct = discharge_threshold_pct
        self.enable_reserves = enable_reserves

    def select_action(
        self,
        current_step: int,
        dt_hours: float,
        spot_price: float,
        soc: float,
        p25: Optional[float] = None,
        p75: Optional[float] = None,
        price_forecast: Optional[np.ndarray] = None,
    ) -> np.ndarray:
        """Select a 2D control action [a_dispatch, a_reserve].

        Args:
            current_step: Step index in episode (0..95).
            dt_hours: Step duration in hours (e.g. 0.25).
            spot_price: Current market price ($/MWh).
            soc: Current battery State of Charge [0, 1].
            p25: 25th percentile threshold (if known).
            p75: 75th percentile threshold (if known).
            price_forecast: Optional array of look-ahead prices.

        Returns:
            np.ndarray of shape (2,) with [dispatch ∈ [-1, 1], reserve ∈ [0, 1]].
        """
        hour = (current_step * dt_hours) % 24.0

        if self.strategy == "fixed_window":
            # Fixed Time-of-Use schedule
            if 11.0 <= hour < 15.0:
                # Solar midday belly: Charge
                a_dispatch = -1.0
                a_reserve = 0.0
            elif 18.0 <= hour < 21.0:
                # Evening sunset peak: Discharge
                a_dispatch = 1.0
                a_reserve = 0.0
            else:
                # Shoulder hours: Hold & commit reserves
                a_dispatch = 0.0
                a_reserve = 1.0 if self.enable_reserves else 0.0

        else:
            # Dynamic percentile schedule
            # Infer thresholds if not supplied
            if p25 is None or p75 is None:
                if price_forecast is not None and len(price_forecast) > 0:
                    p25 = float(np.percentile(price_forecast, self.charge_pct))
                    p75 = float(np.percentile(price_forecast, self.discharge_pct))
                else:
                    p25 = 30.0
                    p75 = 80.0

            if spot_price <= p25:
                # Cheap power regime: full charge
                a_dispatch = -1.0
                a_reserve = 0.0
            elif spot_price >= p75:
                # High price peaker regime: full discharge
                a_dispatch = 1.0
                a_reserve = 0.0
            else:
                # Neutral spread: hold and monetize regulation standby
                a_dispatch = 0.0
                a_reserve = 1.0 if self.enable_reserves else 0.0

        return np.array([a_dispatch, a_reserve], dtype=np.float32)

    def evaluate_episode(
        self,
        env: Any,
        seed: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Roll out a complete 96-step episode on the Gymnasium environment.

        Returns:
            Dictionary containing cumulative financial and operational metrics.
        """
        obs, info = env.reset(seed=seed)
        terminated = False
        truncated = False

        frames: List[Dict[str, Any]] = []

        # Extract daily price profile for percentile calculation
        day_prices = env._day_data["spot_price"]
        p25 = float(np.percentile(day_prices, self.charge_pct))
        p75 = float(np.percentile(day_prices, self.discharge_pct))

        while not (terminated or truncated):
            step_idx = info["step"]
            spot_p = info["spot_price"]
            soc = info["soc"]

            action = self.select_action(
                current_step=step_idx,
                dt_hours=env.dt_hours,
                spot_price=spot_p,
                soc=soc,
                p25=p25,
                p75=p75,
            )

            obs, reward, terminated, truncated, info = env.step(action)

            frames.append({
                "step": info["step"],
                "hour": info["hour"],
                "spot_price": info["spot_price"],
                "reg_price": info["reg_price"],
                "actual_power_mw": info["actual_power_mw"],
                "reserve_committed_mw": info["reserve_committed_mw"],
                "soc": info["soc"],
                "soh": info["soh"],
                "step_net_profit": info["step_reward"],
                "cumulative_net_profit": info["cumulative_reward"],
                "step_degradation_cost": info["step_degradation_cost"],
            })

        logger.debug(
            "Heuristic (%s) completed episode: Net Profit = $%.2f, Degradation = $%.2f",
            self.strategy,
            info["cumulative_reward"],
            info["cumulative_degradation_cost"],
        )

        return {
            "strategy": self.strategy,
            "net_profit": round(float(info["cumulative_reward"]), 2),
            "spot_revenue": round(float(info["cumulative_spot_revenue"]), 2),
            "reserve_revenue": round(float(info["cumulative_reserve_revenue"]), 2),
            "degradation_cost": round(float(info["cumulative_degradation_cost"]), 2),
            "final_soc": round(float(info["soc"]), 3),
            "final_soh": round(float(info["soh"]), 5),
            "frames": frames,
        }
