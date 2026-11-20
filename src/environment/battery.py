"""Cyber-Physical Battery Energy Storage System (BESS) Simulation.

Models a utility-scale 10 MWh / 2.5 MW lithium iron phosphate (LFP)
battery container with:
  - Asymmetric one-way inverter efficiency (η = √η_rt ≈ 0.938)
  - Continuous inverter power clamping and SoC boundary enforcement
  - Parasitic HVAC chiller thermodynamics (COP-based electrical draw)
  - Newton's-law-of-cooling thermal model for cell temperature
  - Online ASTM E1049-85 Rainflow degradation tracking
  - Frequency regulation reserve headroom allocation

This is the core physics engine of the AMOGHA digital twin.  It knows
nothing about markets, rewards, or AI — it only models what happens
physically when you push or pull power from the battery.

Reference: System Specification §3 — Mathematical Foundations

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Dict, Any, Optional

from src.environment.degradation import OnlineRainflowCounter


@dataclass
class BatteryConfig:
    """All physical parameters for a BESS container.

    Loaded from ``configs/battery_config.yaml`` or constructed directly
    for testing.
    """
    # Core electrical
    capacity_mwh: float = 10.0
    max_power_mw: float = 2.5
    round_trip_efficiency: float = 0.88
    soc_min: float = 0.05
    soc_max: float = 0.95
    initial_soc: float = 0.50
    replacement_cost_per_mwh: float = 150_000.0

    # Degradation (Wöhler S-N curve)
    reference_cycles: float = 3000.0
    wohler_exponent: float = 2.27
    min_cycle_depth: float = 0.001

    # HVAC thermal
    hvac_setpoint_c: float = 25.0
    hvac_cop: float = 3.2
    thermal_conductance_kw_per_c: float = 2.0
    cell_thermal_mass_kwh_per_c: float = 5.0
    cycling_heat_coefficient: float = 0.015

    @classmethod
    def from_yaml_dict(cls, cfg: dict) -> "BatteryConfig":
        """Construct from a parsed YAML config dictionary."""
        b = cfg.get("battery", {})
        d = cfg.get("degradation", {})
        h = cfg.get("hvac", {})
        return cls(
            capacity_mwh=b.get("capacity_mwh", 10.0),
            max_power_mw=b.get("max_power_mw", 2.5),
            round_trip_efficiency=b.get("round_trip_efficiency", 0.88),
            soc_min=b.get("soc_min", 0.05),
            soc_max=b.get("soc_max", 0.95),
            initial_soc=b.get("initial_soc", 0.50),
            replacement_cost_per_mwh=b.get("replacement_cost_per_mwh", 150_000.0),
            reference_cycles=d.get("reference_cycles_at_100pct_dod", 3000.0),
            wohler_exponent=d.get("wohler_exponent", 2.27),
            min_cycle_depth=d.get("min_cycle_depth", 0.001),
            hvac_setpoint_c=h.get("setpoint_celsius", 25.0),
            hvac_cop=h.get("cop", 3.2),
            thermal_conductance_kw_per_c=h.get("thermal_conductance_kw_per_c", 2.0),
            cell_thermal_mass_kwh_per_c=h.get("cell_thermal_mass_kwh_per_c", 5.0),
            cycling_heat_coefficient=h.get("cycling_heat_coefficient", 0.015),
        )

    @property
    def eta_one_way(self) -> float:
        """One-way inverter efficiency: η = √η_rt."""
        return math.sqrt(self.round_trip_efficiency)

    @property
    def usable_capacity_mwh(self) -> float:
        """Energy between soc_min and soc_max."""
        return (self.soc_max - self.soc_min) * self.capacity_mwh


class Battery:
    """Cyber-physical BESS digital twin.

    Tracks the internal electrochemical and thermal state of a utility-
    scale battery container across discrete 15-minute time steps.

    Example::

        cfg = BatteryConfig()
        batt = Battery(cfg)
        batt.reset()
        result = batt.step(
            target_power_mw=2.0,    # discharge 2 MW
            reserve_mw=0.3,         # commit 0.3 MW to regulation
            ambient_temp_c=35.0,    # hot day
            dt_hours=0.25,          # 15-minute step
        )
        print(result["soc"], result["hvac_power_mw"])
    """

    def __init__(self, config: BatteryConfig):
        self.cfg = config
        self.eta = config.eta_one_way

        # State variables (set by reset)
        self.soc: float = config.initial_soc
        self.cell_temp_c: float = config.hvac_setpoint_c

        # Online degradation tracker
        self.rainflow = OnlineRainflowCounter(
            min_depth=config.min_cycle_depth,
            reference_cycles=config.reference_cycles,
            wohler_exponent=config.wohler_exponent,
        )

        # Cumulative counters
        self.cumulative_throughput_mwh: float = 0.0
        self.cumulative_hvac_energy_mwh: float = 0.0
        self.cumulative_degradation_cost: float = 0.0

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def reset(self, initial_soc: Optional[float] = None) -> None:
        """Reset battery to initial conditions for a new episode."""
        self.soc = initial_soc if initial_soc is not None else self.cfg.initial_soc
        self.cell_temp_c = self.cfg.hvac_setpoint_c
        self.rainflow.reset()
        self.cumulative_throughput_mwh = 0.0
        self.cumulative_hvac_energy_mwh = 0.0
        self.cumulative_degradation_cost = 0.0

    # ------------------------------------------------------------------
    # Core simulation step
    # ------------------------------------------------------------------

    def step(
        self,
        target_power_mw: float,
        reserve_mw: float,
        ambient_temp_c: float,
        dt_hours: float = 0.25,
    ) -> Dict[str, Any]:
        """Execute one time step of battery operation.

        The step proceeds through five stages:
          1. Reserve headroom allocation
          2. Dispatch power clamping (inverter + SoC limits)
          3. SoC state transition
          4. Rainflow degradation tracking
          5. HVAC thermal model

        Args:
            target_power_mw: Desired dispatch.  Positive = discharge
                (sell to grid), negative = charge (buy from grid).
            reserve_mw: Capacity committed to frequency regulation.
                Must be ≥ 0.  Reserves reduce available dispatch headroom.
            ambient_temp_c: Ambient temperature outside the container (°C).
            dt_hours: Duration of this time step in hours (default 0.25).

        Returns:
            Dictionary of step telemetry including actual power delivered,
            updated SoC, thermal state, and degradation metrics.
        """
        cfg = self.cfg

        # === Stage 1: Reserve headroom ===
        reserve_mw = max(0.0, min(reserve_mw, cfg.max_power_mw))
        dispatch_headroom_mw = cfg.max_power_mw - reserve_mw

        # === Stage 2: Dispatch clamping ===
        actual_power = max(-dispatch_headroom_mw, min(dispatch_headroom_mw, target_power_mw))
        is_clamped = (abs(actual_power - target_power_mw) > 1e-6)

        # SoC-based clamping
        if actual_power > 0:
            # Discharging: internal energy consumed = P × dt / η
            energy_needed = actual_power * dt_hours / self.eta
            energy_available = (self.soc - cfg.soc_min) * cfg.capacity_mwh
            if energy_needed > energy_available + 1e-9:
                # Clamp to what's available
                actual_power = max(0.0, energy_available * self.eta / dt_hours)
                is_clamped = True
        elif actual_power < 0:
            # Charging: internal energy added = |P| × η × dt
            energy_to_add = abs(actual_power) * self.eta * dt_hours
            headroom = (cfg.soc_max - self.soc) * cfg.capacity_mwh
            if energy_to_add > headroom + 1e-9:
                # Clamp to available headroom
                actual_power = -max(0.0, headroom / (self.eta * dt_hours))
                is_clamped = True

        # === Stage 3: SoC transition ===
        old_soc = self.soc
        if actual_power > 0:
            # Discharging: SoC decreases
            # Internal extraction = P_actual × dt / η  (more energy leaves the cell
            # than arrives at the grid due to inverter losses)
            delta_soc = -(actual_power * dt_hours) / (self.eta * cfg.capacity_mwh)
        elif actual_power < 0:
            # Charging: SoC increases
            # Internal addition = |P_actual| × η × dt  (less energy enters the cell
            # than is drawn from the grid)
            delta_soc = (abs(actual_power) * self.eta * dt_hours) / cfg.capacity_mwh
        else:
            delta_soc = 0.0

        self.soc = max(cfg.soc_min, min(cfg.soc_max, self.soc + delta_soc))

        # === Stage 4: Degradation ===
        throughput_mwh = abs(actual_power) * dt_hours
        self.cumulative_throughput_mwh += throughput_mwh

        incremental_damage = self.rainflow.record(self.soc)
        step_degradation_cost = (
            incremental_damage * cfg.replacement_cost_per_mwh * cfg.capacity_mwh
        )
        self.cumulative_degradation_cost += step_degradation_cost

        # === Stage 5: HVAC thermal model ===
        hvac_result = self._thermal_step(actual_power, ambient_temp_c, dt_hours)

        # === Assemble telemetry ===
        return {
            # Dispatch
            "actual_power_mw": actual_power,
            "reserve_committed_mw": reserve_mw,
            "is_clamped": is_clamped,
            # State
            "soc": self.soc,
            "old_soc": old_soc,
            "delta_soc": self.soc - old_soc,
            "soh": self.rainflow.state_of_health,
            # Thermal
            "cell_temp_c": self.cell_temp_c,
            "ambient_temp_c": ambient_temp_c,
            "hvac_power_mw": hvac_result["hvac_power_mw"],
            "hvac_energy_mwh": hvac_result["hvac_energy_mwh"],
            # Degradation
            "throughput_mwh": throughput_mwh,
            "incremental_damage": incremental_damage,
            "step_degradation_cost": step_degradation_cost,
            "cumulative_damage": self.rainflow.cumulative_damage,
            "cumulative_degradation_cost": self.cumulative_degradation_cost,
            # Totals
            "cumulative_throughput_mwh": self.cumulative_throughput_mwh,
            "cumulative_hvac_energy_mwh": self.cumulative_hvac_energy_mwh,
        }

    # ------------------------------------------------------------------
    # Thermal sub-model
    # ------------------------------------------------------------------

    def _thermal_step(
        self,
        actual_power_mw: float,
        ambient_temp_c: float,
        dt_hours: float,
    ) -> Dict[str, float]:
        """Newton's-law-of-cooling thermal model with HVAC chiller.

        Heat sources:
          - I²R cycling losses: proportional to |power|
          - Ambient heat influx: when ambient > cell temp

        Heat sinks:
          - Passive cooling: when cell temp > ambient
          - Active HVAC chiller: when cell temp > setpoint

        The HVAC chiller draws electrical power = cooling_load / COP,
        which is a parasitic loss that reduces net revenue.

        Returns:
            Dict with ``hvac_power_mw`` and ``hvac_energy_mwh``.
        """
        cfg = self.cfg

        # Heat generated by cycling (I²R losses), in kW
        cycling_heat_kw = abs(actual_power_mw) * 1000.0 * cfg.cycling_heat_coefficient

        # Heat exchange with ambient (Newton's law), in kW
        # Positive = heat flowing INTO the cell (hot day)
        # Negative = heat flowing OUT of the cell (cold night, passive cooling)
        ambient_exchange_kw = cfg.thermal_conductance_kw_per_c * (
            ambient_temp_c - self.cell_temp_c
        )

        # Potential temperature without HVAC cooling this step
        heat_influx_kw = cycling_heat_kw + ambient_exchange_kw
        potential_temp_c = self.cell_temp_c + (heat_influx_kw * dt_hours) / cfg.cell_thermal_mass_kwh_per_c

        # HVAC active cooling: chiller engages to pull heat back toward setpoint
        if potential_temp_c > cfg.hvac_setpoint_c:
            cooling_needed_kw = (potential_temp_c - cfg.hvac_setpoint_c) * cfg.cell_thermal_mass_kwh_per_c / dt_hours
            hvac_cooling_kw = cooling_needed_kw
        else:
            hvac_cooling_kw = 0.0

        # HVAC electrical draw (parasitic), in kW → MW
        hvac_electric_kw = hvac_cooling_kw / cfg.hvac_cop
        hvac_power_mw = hvac_electric_kw / 1000.0
        hvac_energy_mwh = hvac_power_mw * dt_hours
        self.cumulative_hvac_energy_mwh += hvac_energy_mwh

        # Net heat rate into the cell and temperature update
        net_heat_kw = heat_influx_kw - hvac_cooling_kw
        delta_temp_c = (net_heat_kw * dt_hours) / cfg.cell_thermal_mass_kwh_per_c
        self.cell_temp_c += delta_temp_c

        return {
            "hvac_power_mw": hvac_power_mw,
            "hvac_energy_mwh": hvac_energy_mwh,
        }
