"""Perfect-Foresight Mixed-Integer Linear Program (MILP) Benchmark.

Formulates the theoretical global upper bound for daily revenue stacking
(spot arbitrage + frequency regulation reserves) using the open-source HiGHS
solver via ``scipy.optimize.milp``.

Mathematical Properties:
  - Exact Global Optimum: Guaranteed 100% capture ceiling under perfect price visibility.
  - Binary Complementarity: Prevents simultaneous charging and discharging via indicator u_t.
  - Physical Inverter Headroom: Enforces P_actual + R_reserve <= P_max.
  - Round-Trip Inverter Losses: Asymmetric one-way efficiency eta = sqrt(eta_rt).
  - Cyclic Neutrality: Enforces final SoC >= initial SoC to eliminate net depletion arbitrage.
  - High-Speed Caching: Caches deterministic day solutions to ``data/benchmarks_cache/``.

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import hashlib
import json
import math
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy.optimize import LinearConstraint, milp

from src.utils.logger import get_logger

logger = get_logger("benchmarks.milp")

DEFAULT_CACHE_DIR = Path("data/benchmarks_cache")


class PerfectForesightMILP:
    """Exact Mixed-Integer Linear Programming solver for BESS dispatch."""

    def __init__(
        self,
        capacity_mwh: float = 10.0,
        max_power_mw: float = 2.5,
        round_trip_efficiency: float = 0.88,
        soc_min: float = 0.05,
        soc_max: float = 0.95,
        initial_soc: float = 0.50,
        replacement_cost_per_mwh: float = 150_000.0,
        reference_cycles: float = 3000.0,
        enforce_cyclic_neutrality: bool = False,
        cache_dir: Optional[Path] = None,
    ):
        self.capacity_mwh = capacity_mwh
        self.max_power_mw = max_power_mw
        self.eta = math.sqrt(round_trip_efficiency)
        self.soc_min = soc_min
        self.soc_max = soc_max
        self.initial_soc = initial_soc
        self.enforce_cyclic_neutrality = enforce_cyclic_neutrality

        # Linearized degradation cost per MWh throughput ($/MWh)
        # C_deg = (Replacement * C_batt) / (2 * N_cycles * C_batt * 0.80)
        self.deg_cost_per_mwh = (
            (replacement_cost_per_mwh * capacity_mwh)
            / (2.0 * reference_cycles * capacity_mwh * 0.80)
        )

        self.cache_dir = cache_dir or DEFAULT_CACHE_DIR
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------------
    # Cache management
    # ------------------------------------------------------------------

    def _generate_cache_key(
        self,
        spot_prices: np.ndarray,
        reg_prices: np.ndarray,
        day_identifier: Optional[str] = None,
    ) -> str:
        """Compute SHA-256 hash key from price vectors and system parameters."""
        if day_identifier:
            return f"milp_day_{day_identifier}"

        hasher = hashlib.sha256()
        hasher.update(spot_prices.tobytes())
        hasher.update(reg_prices.tobytes())
        hasher.update(str(self.capacity_mwh).encode())
        hasher.update(str(self.max_power_mw).encode())
        hasher.update(str(self.initial_soc).encode())
        return f"milp_{hasher.hexdigest()[:16]}"

    def _read_cache(self, key: str) -> Optional[Dict[str, Any]]:
        cache_file = self.cache_dir / f"{key}.json"
        if cache_file.exists():
            try:
                with open(cache_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                logger.debug("Cache hit for MILP key '%s'", key)
                return data
            except Exception as e:
                logger.warning("Failed to read cache file %s: %e", cache_file, e)
        return None

    def _write_cache(self, key: str, data: Dict[str, Any]) -> None:
        cache_file = self.cache_dir / f"{key}.json"
        try:
            with open(cache_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
            logger.debug("Saved MILP solution to cache '%s'", cache_file)
        except Exception as e:
            logger.warning("Failed to write cache file %s: %s", cache_file, e)

    # ------------------------------------------------------------------
    # High-Performance HiGHS MILP Formulation
    # ------------------------------------------------------------------

    def solve(
        self,
        spot_prices: np.ndarray,
        reg_prices: Optional[np.ndarray] = None,
        dt_hours: float = 0.25,
        day_identifier: Optional[str] = None,
        use_cache: bool = True,
    ) -> Dict[str, Any]:
        """Solve exact MILP dispatch schedule for a full horizon (e.g. 96 steps).

        Args:
            spot_prices: Array of wholesale electricity prices ($/MWh).
            reg_prices: Array of regulation reserve prices ($/MW/h).
            dt_hours: Step duration in hours (0.25h).
            day_identifier: Optional day label (e.g. 'day_15') for cache.
            use_cache: Whether to read/write persistent disk cache.

        Returns:
            Dictionary containing optimal profit, capture rate, and time-series schedule.
        """
        spot_prices = np.asarray(spot_prices, dtype=np.float64)
        T = len(spot_prices)

        if reg_prices is None:
            reg_prices = np.zeros(T, dtype=np.float64)
        else:
            reg_prices = np.asarray(reg_prices, dtype=np.float64)

        # 1. Check cache
        cache_key = self._generate_cache_key(spot_prices, reg_prices, day_identifier)
        if use_cache:
            cached = self._read_cache(cache_key)
            if cached is not None:
                return cached

        t_start = time.perf_counter()

        # -----------------------------------------------------------
        # Variable Index Layout:
        #   p_dis: [0 .. T-1]         (Discharge power, MW)
        #   p_ch:  [T .. 2T-1]        (Charge power, MW)
        #   r_reg: [2T .. 3T-1]       (Reserve capacity, MW)
        #   u:     [3T .. 4T-1]       (Binary: 1=discharging, 0=charging)
        #   soc:   [4T .. 5T]         (State of charge, length T+1)
        # Total variables: 5T + 1
        # -----------------------------------------------------------
        num_vars = 5 * T + 1
        idx_p_dis = 0
        idx_p_ch = T
        idx_r_reg = 2 * T
        idx_u = 3 * T
        idx_soc = 4 * T

        # Objective Function: Minimize -Profit
        # Profit = sum_t [ (p_dis - p_ch)*spot*dt + r_reg*reg*dt - C_deg*(p_dis + p_ch)*dt ]
        c = np.zeros(num_vars, dtype=np.float64)
        for t in range(T):
            # p_dis contributes: +(spot - C_deg) * dt -> minimize negative
            c[idx_p_dis + t] = -(spot_prices[t] - self.deg_cost_per_mwh) * dt_hours
            # p_ch contributes: -(spot + C_deg) * dt -> minimize positive
            c[idx_p_ch + t] = (spot_prices[t] + self.deg_cost_per_mwh) * dt_hours
            # r_reg contributes: +reg * dt -> minimize negative
            c[idx_r_reg + t] = -reg_prices[t] * dt_hours

        # Variable Bounds [lower, upper]
        lb = np.zeros(num_vars, dtype=np.float64)
        ub = np.zeros(num_vars, dtype=np.float64)

        # p_dis, p_ch, r_reg in [0, P_max]
        for t in range(T):
            lb[idx_p_dis + t] = 0.0
            ub[idx_p_dis + t] = self.max_power_mw

            lb[idx_p_ch + t] = 0.0
            ub[idx_p_ch + t] = self.max_power_mw

            lb[idx_r_reg + t] = 0.0
            ub[idx_r_reg + t] = self.max_power_mw

            # Binary u_t in [0, 1]
            lb[idx_u + t] = 0.0
            ub[idx_u + t] = 1.0

        # SoC in [soc_min, soc_max]
        for t in range(T + 1):
            lb[idx_soc + t] = self.soc_min
            ub[idx_soc + t] = self.soc_max

        # Integrality vector: 1 for binary/integer, 0 for continuous
        integrality = np.zeros(num_vars, dtype=np.int32)
        for t in range(T):
            integrality[idx_u + t] = 1  # binary

        # -----------------------------------------------------------
        # Linear Constraints: A_ub * x <= b_ub and A_eq * x == b_eq
        # -----------------------------------------------------------
        rows: List[np.ndarray] = []
        lhs_bounds: List[float] = []
        rhs_bounds: List[float] = []

        def add_constraint(row: np.ndarray, lower: float, upper: float):
            rows.append(row)
            lhs_bounds.append(lower)
            rhs_bounds.append(upper)

        P_max = self.max_power_mw

        # 1. Non-simultaneous charge / discharge:
        #    p_dis[t] - P_max * u[t] <= 0
        #    p_ch[t] + P_max * u[t] <= P_max
        for t in range(T):
            r1 = np.zeros(num_vars)
            r1[idx_p_dis + t] = 1.0
            r1[idx_u + t] = -P_max
            add_constraint(r1, -np.inf, 0.0)

            r2 = np.zeros(num_vars)
            r2[idx_p_ch + t] = 1.0
            r2[idx_u + t] = P_max
            add_constraint(r2, -np.inf, P_max)

        # 2. Inverter capacity with reserves:
        #    p_dis[t] + r_reg[t] <= P_max
        #    p_ch[t] + r_reg[t] <= P_max
        for t in range(T):
            r3 = np.zeros(num_vars)
            r3[idx_p_dis + t] = 1.0
            r3[idx_r_reg + t] = 1.0
            add_constraint(r3, -np.inf, P_max)

            r4 = np.zeros(num_vars)
            r4[idx_p_ch + t] = 1.0
            r4[idx_r_reg + t] = 1.0
            add_constraint(r4, -np.inf, P_max)

        # 3. SoC Dynamic Energy Balance:
        #    soc[t+1] - soc[t] - (eta * dt / C)*p_ch[t] + (dt / (eta * C))*p_dis[t] = 0
        coeff_ch = (self.eta * dt_hours) / self.capacity_mwh
        coeff_dis = dt_hours / (self.eta * self.capacity_mwh)
        for t in range(T):
            r_dyn = np.zeros(num_vars)
            r_dyn[idx_soc + t + 1] = 1.0
            r_dyn[idx_soc + t] = -1.0
            r_dyn[idx_p_ch + t] = -coeff_ch
            r_dyn[idx_p_dis + t] = coeff_dis
            add_constraint(r_dyn, 0.0, 0.0)  # equality

        # 4. Initial Condition: soc[0] == initial_soc
        r_init = np.zeros(num_vars)
        r_init[idx_soc] = 1.0
        add_constraint(r_init, self.initial_soc, self.initial_soc)

        # 5. Cyclic Energy Neutrality: soc[T] >= initial_soc (if enforced)
        if self.enforce_cyclic_neutrality:
            r_final = np.zeros(num_vars)
            r_final[idx_soc + T] = 1.0
            add_constraint(r_final, self.initial_soc, np.inf)

        A = np.vstack(rows)
        constraints = LinearConstraint(A, lhs_bounds, rhs_bounds)
        bounds = (lb, ub)

        # Run HiGHS MILP Solver
        res = milp(
            c=c,
            integrality=integrality,
            bounds=bounds,
            constraints=constraints,
        )

        solve_time_ms = round((time.perf_counter() - t_start) * 1000.0, 1)

        if not res.success:
            logger.error("HiGHS solver failed: %s", res.status)
            raise RuntimeError(f"MILP solve failed: {res.status}")

        # Extract optimal solution trajectories
        sol = res.x
        p_dis_opt = sol[idx_p_dis : idx_p_dis + T]
        p_ch_opt = sol[idx_p_ch : idx_p_ch + T]
        r_reg_opt = sol[idx_r_reg : idx_r_reg + T]
        soc_opt = sol[idx_soc : idx_soc + T + 1]

        # Calculate financial components
        actual_power = p_dis_opt - p_ch_opt
        step_spot_revenue = actual_power * spot_prices * dt_hours
        step_reserve_revenue = r_reg_opt * reg_prices * dt_hours
        step_deg_cost = (p_dis_opt + p_ch_opt) * dt_hours * self.deg_cost_per_mwh
        step_net_profit = step_spot_revenue + step_reserve_revenue - step_deg_cost

        total_net_profit = float(np.sum(step_net_profit))
        total_spot_rev = float(np.sum(step_spot_revenue))
        total_reg_rev = float(np.sum(step_reserve_revenue))
        total_deg_cost = float(np.sum(step_deg_cost))

        frames = []
        for t in range(T):
            frames.append({
                "step": t,
                "hour": round(t * dt_hours, 2),
                "spot_price": round(float(spot_prices[t]), 2),
                "reg_price": round(float(reg_prices[t]), 2),
                "actual_power_mw": round(float(actual_power[t]), 3),
                "reserve_committed_mw": round(float(r_reg_opt[t]), 3),
                "soc": round(float(soc_opt[t]), 3),
                "step_net_profit": round(float(step_net_profit[t]), 2),
                "cumulative_net_profit": round(float(np.sum(step_net_profit[: t + 1])), 2),
                "step_degradation_cost": round(float(step_deg_cost[t]), 2),
            })

        output = {
            "solver": "HiGHS (scipy.optimize.milp)",
            "solve_time_ms": solve_time_ms,
            "net_profit": round(total_net_profit, 2),
            "spot_revenue": round(total_spot_rev, 2),
            "reserve_revenue": round(total_reg_rev, 2),
            "degradation_cost": round(total_deg_cost, 2),
            "capture_rate_pct": 100.0,  # Reference ceiling = 100%
            "final_soc": round(float(soc_opt[-1]), 3),
            "frames": frames,
        }

        # Cache solution
        if use_cache:
            self._write_cache(cache_key, output)

        logger.info(
            "HiGHS MILP solved in %sms: Global Max Net Profit = $%.2f (Spot: $%.2f, Reg: $%.2f, Deg: $%.2f)",
            solve_time_ms,
            total_net_profit,
            total_spot_rev,
            total_reg_rev,
            total_deg_cost,
        )

        return output
