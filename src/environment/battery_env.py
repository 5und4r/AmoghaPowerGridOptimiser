"""Farama Gymnasium Environment for BESS Market Arbitrage & Reserve Co-Optimization.

Wraps the cyber-physical ``Battery`` digital twin in a standard
Gymnasium interface so it can be driven by heuristic rules (Phase 3),
reinforcement learning agents (Phase 4), or human players (Phase 6).

Key design decisions:
  - **Dual action space**: ``[a_dispatch ∈ [-1,1], a_reserve ∈ [0,1]]``
    with the inverter constraint ``|a_dispatch| + a_reserve ≤ 1.0``.
  - **Rich observation vector**: ``(7 + 2H)``-dimensional, where H is
    the forecast horizon.  In Phase 1 forecasts are synthetic;
    Phase 4 replaces them with the trained Pinball quantile model.
  - **XAI attribution hooks**: Each step returns a ``step_attribution``
    dict inside ``info`` with structured decision factors for the
    explainability engine (Phase 5).
  - **Synthetic market data**: Until Phase 2 wires up CAISO/NREL,
    the environment generates a realistic "duck curve" price profile,
    solar generation curve, and ambient temperature cycle.

Reference: System Specification §3.1–§3.5

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import math
import os
from typing import Any, Dict, Optional, Tuple

import numpy as np
try:
    import gymnasium as gym
    from gymnasium import spaces
except ImportError:
    import gym
    from gym import spaces

from src.environment.battery import Battery, BatteryConfig


# ---------------------------------------------------------------------------
# Synthetic market data generator (placeholder until Phase 2)
# ---------------------------------------------------------------------------

def generate_synthetic_day(
    steps: int = 96,
    dt_hours: float = 0.25,
    seed: Optional[int] = None,
) -> Dict[str, np.ndarray]:
    """Generate one synthetic 24-hour market day.

    Produces realistic CAISO-like "duck curve" spot prices, bell-curve
    solar generation, sinusoidal ambient temperature, and flat-ish
    regulation reserve prices.

    This is a temporary stand-in; Phase 2 replaces it with real
    CAISO LMP + NREL NSRDB data.

    Args:
        steps: Number of time steps (default 96 for 15-min resolution).
        dt_hours: Duration of each step in hours.
        seed: Optional RNG seed for reproducibility.

    Returns:
        Dictionary with arrays of length ``steps``:
          - ``spot_price``: Wholesale electricity price ($/MWh)
          - ``reg_price``: Regulation reserve capacity price ($/MW/h)
          - ``solar_gen``: Solar generation (MW, 0–2.5)
          - ``ambient_temp_c``: Ambient temperature (°C)
          - ``hour``: Hour-of-day for each step (0–24)
    """
    rng = np.random.default_rng(seed)
    hours = np.arange(steps) * dt_hours  # 0.0, 0.25, ..., 23.75

    # --- Spot price: CAISO duck curve ---
    # Base load ~$40, midday solar depression to ~$15–25, evening peak ~$120–250
    base = 40.0
    solar_depression = -25.0 * np.exp(-0.5 * ((hours - 13.0) / 2.5) ** 2)
    evening_peak = 150.0 * np.exp(-0.5 * ((hours - 19.5) / 1.8) ** 2)
    morning_bump = 20.0 * np.exp(-0.5 * ((hours - 7.5) / 1.5) ** 2)
    noise = rng.normal(0, 5.0, steps)
    spot_price = np.maximum(5.0, base + solar_depression + evening_peak + morning_bump + noise)

    # --- Regulation reserve price ---
    # Relatively stable $20–30/MW/h with slight evening premium
    reg_base = 25.0
    reg_evening = 10.0 * np.exp(-0.5 * ((hours - 19.0) / 3.0) ** 2)
    reg_noise = rng.normal(0, 2.0, steps)
    reg_price = np.maximum(5.0, reg_base + reg_evening + reg_noise)

    # --- Solar generation: bell curve centered at noon ---
    solar_peak_mw = 2.0  # peak solar output
    solar_gen = solar_peak_mw * np.maximum(
        0.0,
        np.exp(-0.5 * ((hours - 12.5) / 3.0) ** 2)
        - 0.05  # zero at night
    )
    solar_gen = np.maximum(0.0, solar_gen)
    # Add light cloud noise
    solar_gen *= np.maximum(0.7, 1.0 + rng.normal(0, 0.05, steps))

    # --- Ambient temperature: sinusoidal, peak at 15:00 ---
    temp_mean = 28.0
    temp_amplitude = 8.0
    ambient_temp = temp_mean + temp_amplitude * np.sin(
        2 * np.pi * (hours - 9.0) / 24.0
    )
    ambient_temp += rng.normal(0, 0.5, steps)

    return {
        "spot_price": spot_price,
        "reg_price": reg_price,
        "solar_gen": solar_gen,
        "ambient_temp_c": ambient_temp,
        "hour": hours,
    }


# ---------------------------------------------------------------------------
# XAI attribution contract (Phase 5 hook)
# ---------------------------------------------------------------------------

def compute_step_attribution(
    spot_price: float,
    daily_mean_price: float,
    reg_price: float,
    solar_gen: float,
    soc: float,
    soc_min: float,
    soc_max: float,
    ambient_temp_c: float,
    hvac_setpoint_c: float,
    price_forecast: np.ndarray,
) -> Dict[str, float]:
    """Compute structured decision factors for XAI consumption.

    This function distils the raw telemetry into interpretable
    attribution dimensions that the Phase 5 explainability engine
    will use for SHAP-style waterfall charts and Gemini rationale
    generation.

    Returns a dict with keys:
      - ``spot_price_signal``: How far above/below the daily mean the
        current price is (normalized).
      - ``evening_peak_opportunity``: Max forecasted price relative to
        current — indicates whether holding energy is worthwhile.
      - ``solar_absorption_potential``: Solar available for free charging.
      - ``soc_charge_headroom``: Room to charge (0 = full, 1 = empty).
      - ``soc_discharge_headroom``: Room to discharge (0 = empty, 1 = full).
      - ``thermal_stress``: How far above HVAC setpoint (0 = cool).
      - ``reserve_attractiveness``: Reg price relative to spot — when
        high, holding reserve is better than speculative dispatch.
    """
    price_range = max(1.0, daily_mean_price * 0.5)  # avoid div by zero
    spot_signal = (spot_price - daily_mean_price) / price_range

    if len(price_forecast) > 0:
        peak_opportunity = (float(np.max(price_forecast)) - spot_price) / price_range
    else:
        peak_opportunity = 0.0

    max_solar = 2.5  # MW nameplate
    solar_potential = solar_gen / max(0.01, max_solar)

    charge_headroom = (soc_max - soc) / (soc_max - soc_min)
    discharge_headroom = (soc - soc_min) / (soc_max - soc_min)

    thermal = max(0.0, ambient_temp_c - hvac_setpoint_c) / 20.0  # normalize to ~[0,1]

    reserve_attract = reg_price / max(1.0, spot_price)

    return {
        "spot_price_signal": float(np.clip(spot_signal, -2, 2)),
        "evening_peak_opportunity": float(np.clip(peak_opportunity, -1, 5)),
        "solar_absorption_potential": float(np.clip(solar_potential, 0, 1)),
        "soc_charge_headroom": float(np.clip(charge_headroom, 0, 1)),
        "soc_discharge_headroom": float(np.clip(discharge_headroom, 0, 1)),
        "thermal_stress": float(np.clip(thermal, 0, 1)),
        "reserve_attractiveness": float(np.clip(reserve_attract, 0, 3)),
    }


# ---------------------------------------------------------------------------
# Gymnasium Environment
# ---------------------------------------------------------------------------

class BatteryArbitrageEnv(gym.Env):
    """Farama Gymnasium environment for BESS arbitrage with reserves.

    Action Space (continuous, 2-D):
        ``Box([-1, 0], [1, 1], shape=(2,), dtype=float32)``

        - ``action[0]`` (dispatch): Fraction of max power.
          Negative = charge, positive = discharge.
        - ``action[1]`` (reserve): Fraction of max power committed
          to frequency regulation capacity.
        - Inverter constraint: ``|a[0]| + a[1] ≤ 1.0`` (enforced
          by proportional clamping inside ``step()``).

    Observation Space (continuous, (7 + 2H)-D):
        ``Box(shape=(7 + 2 * forecast_horizon,), dtype=float32)``

        Fixed features (7):
          [0] soc               — State of Charge [0, 1]
          [1] spot_price_norm   — Current spot price / 100
          [2] reg_price_norm    — Current reg price / 50
          [3] solar_gen_norm    — Current solar / 2.5
          [4] sin_hour          — sin(2π × hour / 24)
          [5] cos_hour          — cos(2π × hour / 24)
          [6] ambient_temp_norm — (ambient − 25) / 15

        Forecast features (2H):
          [7 .. 7+H-1]     — Spot price forecast (normalized)
          [7+H .. 7+2H-1]  — Solar generation forecast (normalized)

    Reward:
        R_t = (spot cash flow) + (reserve revenue) − (degradation cost)
              − (HVAC parasitic cost) − (boundary penalty)
    """

    metadata = {"render_modes": []}

    def __init__(
        self,
        battery_config: Optional[BatteryConfig] = None,
        market_data: Optional[Dict[str, np.ndarray]] = None,
        forecast_horizon: int = 24,
        episode_length: int = 96,
        dt_hours: float = 0.25,
        boundary_penalty_weight: float = 1000.0,
        seed: Optional[int] = None,
    ):
        """
        Args:
            battery_config: Physical battery parameters.  If None, uses defaults.
            market_data: Pre-loaded market arrays (from Phase 2 data pipeline).
                If None, synthetic duck-curve data is generated per episode.
            forecast_horizon: Number of future steps visible in observation.
            episode_length: Steps per episode (96 = 24 hours at 15-min).
            dt_hours: Time step duration.
            boundary_penalty_weight: Penalty multiplier for SoC violations.
            seed: RNG seed.
        """
        super().__init__()

        self.battery_config = battery_config or BatteryConfig()
        self.battery = Battery(self.battery_config)
        self.forecast_horizon = forecast_horizon
        self.episode_length = episode_length
        self.dt_hours = dt_hours
        self.boundary_penalty_weight = boundary_penalty_weight
        self._rng_seed = seed

        # External market data (None → generate synthetic each episode)
        self._external_data = market_data
        self._day_data: Optional[Dict[str, np.ndarray]] = None

        # --- Action space ---
        # [dispatch ∈ [-1,1], reserve ∈ [0,1]]
        self.action_space = spaces.Box(
            low=np.array([-1.0, 0.0], dtype=np.float32),
            high=np.array([1.0, 1.0], dtype=np.float32),
            shape=(2,),
            dtype=np.float32,
        )

        # --- Observation space ---
        obs_dim = 7 + 2 * forecast_horizon
        self.observation_space = spaces.Box(
            low=-np.inf,
            high=np.inf,
            shape=(obs_dim,),
            dtype=np.float32,
        )

        # Episode state
        self.current_step: int = 0
        self.cumulative_reward: float = 0.0
        self.cumulative_spot_revenue: float = 0.0
        self.cumulative_reserve_revenue: float = 0.0

    # ------------------------------------------------------------------
    # Gymnasium API
    # ------------------------------------------------------------------

    def reset(
        self,
        *,
        seed: Optional[int] = None,
        options: Optional[dict] = None,
    ) -> Tuple[np.ndarray, Dict[str, Any]]:
        """Reset the environment for a new episode.

        Generates (or selects) a day of market data and resets the
        battery to its initial state.

        Returns:
            (observation, info) tuple.
        """
        super().reset(seed=seed)
        effective_seed = seed if seed is not None else self._rng_seed

        # Generate or select market data for this episode
        if self._external_data is not None:
            self._day_data = self._select_day_from_dataset(effective_seed)
        else:
            self._day_data = generate_synthetic_day(
                steps=self.episode_length,
                dt_hours=self.dt_hours,
                seed=effective_seed,
            )

        # Reset battery
        self.battery.reset()

        # Reset episode counters
        self.current_step = 0
        self.cumulative_reward = 0.0
        self.cumulative_spot_revenue = 0.0
        self.cumulative_reserve_revenue = 0.0

        obs = self._build_observation()
        info = self._build_info(step_result=None)
        return obs, info

    def step(
        self,
        action: np.ndarray,
    ) -> Tuple[np.ndarray, float, bool, bool, Dict[str, Any]]:
        """Execute one time step.

        Args:
            action: ``[a_dispatch, a_reserve]`` array.
                Also accepts a scalar (1-D backwards compatibility):
                treated as dispatch-only with zero reserve.

        Returns:
            (observation, reward, terminated, truncated, info)
        """
        # --- Parse action ---
        action = np.asarray(action, dtype=np.float32).flatten()
        if len(action) == 1:
            a_dispatch = float(np.clip(action[0], -1.0, 1.0))
            a_reserve = 0.0
        else:
            a_dispatch = float(np.clip(action[0], -1.0, 1.0))
            a_reserve = float(np.clip(action[1], 0.0, 1.0))

        # Enforce inverter constraint: |dispatch| + reserve ≤ 1.0
        total = abs(a_dispatch) + a_reserve
        if total > 1.0:
            scale = 1.0 / total
            a_dispatch *= scale
            a_reserve *= scale

        # Convert to physical units
        target_power_mw = a_dispatch * self.battery_config.max_power_mw
        reserve_mw = a_reserve * self.battery_config.max_power_mw

        # Get current market conditions
        data = self._day_data
        t = min(self.current_step, len(data["spot_price"]) - 1)
        spot_price = float(data["spot_price"][t])
        reg_price = float(data["reg_price"][t])
        solar_gen = float(data["solar_gen"][t])
        ambient_temp = float(data["ambient_temp_c"][t])

        # --- Step the battery physics ---
        step_result = self.battery.step(
            target_power_mw=target_power_mw,
            reserve_mw=reserve_mw,
            ambient_temp_c=ambient_temp,
            dt_hours=self.dt_hours,
        )

        actual_power = step_result["actual_power_mw"]
        reserve_committed = step_result["reserve_committed_mw"]
        hvac_power = step_result["hvac_power_mw"]

        # --- Compute reward components ---

        # 1. Spot market cash flow: positive when discharging (selling)
        #    Revenue = P_actual × price × dt
        step_spot_revenue = actual_power * spot_price * self.dt_hours

        # 2. Regulation reserve revenue: capacity payment for committed MW
        #    Revenue = reserved_MW × reg_price × dt
        step_reserve_revenue = reserve_committed * reg_price * self.dt_hours

        # 3. Degradation cost (from battery step)
        step_degradation_cost = step_result["step_degradation_cost"]

        # 4. HVAC parasitic cost (at spot price — the HVAC electricity is bought)
        step_hvac_cost = hvac_power * spot_price * self.dt_hours

        # 5. SoC boundary violation penalty (soft constraint)
        soc = step_result["soc"]
        boundary_penalty = self.boundary_penalty_weight * (
            max(0.0, soc - self.battery_config.soc_max) ** 2
            + max(0.0, self.battery_config.soc_min - soc) ** 2
        )

        # Net reward
        reward = (
            step_spot_revenue
            + step_reserve_revenue
            - step_degradation_cost
            - step_hvac_cost
            - boundary_penalty
        )

        # Update cumulative counters
        self.cumulative_reward += reward
        self.cumulative_spot_revenue += step_spot_revenue
        self.cumulative_reserve_revenue += step_reserve_revenue

        # Advance step
        self.current_step += 1
        terminated = (self.current_step >= self.episode_length)
        truncated = False

        # Finalize residual degradation at end of episode
        if terminated:
            residual_damage = self.battery.rainflow.finalize_residuals()
            residual_cost = (
                residual_damage
                * self.battery_config.replacement_cost_per_mwh
                * self.battery_config.capacity_mwh
            )
            self.battery.cumulative_degradation_cost += residual_cost
            self.cumulative_reward -= residual_cost

        # Build outputs
        obs = self._build_observation()
        info = self._build_info(
            step_result=step_result,
            spot_price=spot_price,
            reg_price=reg_price,
            solar_gen=solar_gen,
            ambient_temp_c=ambient_temp,
            step_spot_revenue=step_spot_revenue,
            step_reserve_revenue=step_reserve_revenue,
            step_degradation_cost=step_degradation_cost,
            step_hvac_cost=step_hvac_cost,
            reward=reward,
        )

        return obs, float(reward), terminated, truncated, info

    # ------------------------------------------------------------------
    # Observation construction
    # ------------------------------------------------------------------

    def _build_observation(self) -> np.ndarray:
        """Construct the observation vector for the current state."""
        data = self._day_data
        t = min(self.current_step, len(data["hour"]) - 1)
        hour = float(data["hour"][t])

        # Fixed features (7)
        obs_fixed = np.array([
            self.battery.soc,
            float(data["spot_price"][t]) / 100.0,         # normalize
            float(data["reg_price"][t]) / 50.0,            # normalize
            float(data["solar_gen"][t]) / 2.5,             # normalize
            math.sin(2.0 * math.pi * hour / 24.0),
            math.cos(2.0 * math.pi * hour / 24.0),
            (float(data["ambient_temp_c"][t]) - 25.0) / 15.0,
        ], dtype=np.float32)

        # Forecast features (2H): look-ahead window into the day's data
        H = self.forecast_horizon
        price_forecast = np.zeros(H, dtype=np.float32)
        solar_forecast = np.zeros(H, dtype=np.float32)
        for i in range(H):
            future_t = t + 1 + i
            if future_t < len(data["spot_price"]):
                price_forecast[i] = float(data["spot_price"][future_t]) / 100.0
                solar_forecast[i] = float(data["solar_gen"][future_t]) / 2.5
            else:
                # Beyond episode: repeat last known value
                price_forecast[i] = price_forecast[max(0, i - 1)]
                solar_forecast[i] = solar_forecast[max(0, i - 1)]

        obs = np.concatenate([obs_fixed, price_forecast, solar_forecast])
        return obs

    # ------------------------------------------------------------------
    # Info dict with XAI attribution hooks
    # ------------------------------------------------------------------

    def _build_info(
        self,
        step_result: Optional[Dict] = None,
        **kwargs,
    ) -> Dict[str, Any]:
        """Build the info dict returned alongside observations.

        Includes raw telemetry AND the structured XAI attribution
        contract for the Phase 5 explainability engine.
        """
        data = self._day_data
        t = min(self.current_step, len(data["hour"]) - 1)

        info: Dict[str, Any] = {
            "step": self.current_step,
            "hour": float(data["hour"][t]),
            "soc": self.battery.soc,
            "soh": self.battery.rainflow.state_of_health,
            "cell_temp_c": self.battery.cell_temp_c,
            "spot_price": float(data["spot_price"][t]),
            "reg_price": float(data["reg_price"][t]),
            "solar_gen": float(data["solar_gen"][t]),
            "ambient_temp_c": float(data["ambient_temp_c"][t]),
            "cumulative_reward": self.cumulative_reward,
            "cumulative_spot_revenue": self.cumulative_spot_revenue,
            "cumulative_reserve_revenue": self.cumulative_reserve_revenue,
            "cumulative_degradation_cost": self.battery.cumulative_degradation_cost,
        }

        if step_result is not None:
            info.update({
                "actual_power_mw": step_result["actual_power_mw"],
                "reserve_committed_mw": step_result["reserve_committed_mw"],
                "is_clamped": step_result["is_clamped"],
                "hvac_power_mw": step_result["hvac_power_mw"],
                "step_spot_revenue": kwargs.get("step_spot_revenue", 0.0),
                "step_reserve_revenue": kwargs.get("step_reserve_revenue", 0.0),
                "step_degradation_cost": kwargs.get("step_degradation_cost", 0.0),
                "step_hvac_cost": kwargs.get("step_hvac_cost", 0.0),
                "step_reward": kwargs.get("reward", 0.0),
            })

        # --- XAI attribution hook (Phase 5 contract) ---
        # Build forecast window for attribution
        H = self.forecast_horizon
        price_forecast_raw = np.zeros(H)
        for i in range(H):
            ft = t + 1 + i
            if ft < len(data["spot_price"]):
                price_forecast_raw[i] = data["spot_price"][ft]

        daily_mean_price = float(np.mean(data["spot_price"]))
        info["step_attribution"] = compute_step_attribution(
            spot_price=float(data["spot_price"][t]),
            daily_mean_price=daily_mean_price,
            reg_price=float(data["reg_price"][t]),
            solar_gen=float(data["solar_gen"][t]),
            soc=self.battery.soc,
            soc_min=self.battery_config.soc_min,
            soc_max=self.battery_config.soc_max,
            ambient_temp_c=float(data["ambient_temp_c"][t]),
            hvac_setpoint_c=self.battery_config.hvac_setpoint_c,
            price_forecast=price_forecast_raw,
        )

        return info

    # ------------------------------------------------------------------
    # Data selection (for Phase 2+ external datasets)
    # ------------------------------------------------------------------

    def _select_day_from_dataset(
        self,
        seed: Optional[int],
    ) -> Dict[str, np.ndarray]:
        """Select a day's worth of data from the external dataset.

        When an external multi-day dataset is provided (Phase 2+),
        this picks a random 96-step window from it.

        Falls back to synthetic data if the dataset is too short.
        """
        dataset = self._external_data
        total_steps = len(dataset["spot_price"])

        if total_steps < self.episode_length:
            # Dataset too short — fall back to synthetic
            return generate_synthetic_day(
                steps=self.episode_length,
                dt_hours=self.dt_hours,
                seed=seed,
            )

        rng = np.random.default_rng(seed)
        max_start = total_steps - self.episode_length
        start = rng.integers(0, max_start + 1)
        end = start + self.episode_length

        return {
            key: arr[start:end]
            for key, arr in dataset.items()
        }
