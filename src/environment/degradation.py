"""ASTM E1049-85 Rainflow Cycle-Counting Engine for Battery Degradation.

Implements the standard four-point Rainflow algorithm for decomposing
irregular State-of-Charge (SoC) time series into discrete fatigue cycles,
combined with the Palmgren-Miner linear cumulative damage rule and a
modified Wöhler S-N power law for lithium-ion cell wear estimation.

Key algorithms implemented:
  1. Turning-point extraction (peak/valley detection)
  2. Four-point Rainflow cycle identification (ASTM E1049-85)
  3. Wöhler S-N curve: N(DoD) = N_ref × DoD^(-β)
  4. Miner's Rule: D = Σ (n_i / N_i)

Usage:
  - Full-history analysis: ``rainflow_count(series)``
  - Online streaming (inside Battery simulation): ``OnlineRainflowCounter``

Reference:
  ASTM E1049-85 (2017), "Standard Practices for Cycle Counting
  in Fatigue Analysis."

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import List, Tuple


# ---------------------------------------------------------------------------
# Data structures
# ---------------------------------------------------------------------------

@dataclass
class FatigueCycle:
    """A single fatigue cycle identified by Rainflow counting.

    Attributes:
        depth:  Depth of the cycle (range in SoC units, 0–1).
        mean:   Mean SoC level at which the cycle occurred.
        count:  1.0 for a closed full cycle, 0.5 for a residual half-cycle.
        damage: Miner's damage fraction attributed to this cycle.
    """
    depth: float
    mean: float
    count: float
    damage: float = 0.0


# ---------------------------------------------------------------------------
# Wöhler S-N curve and Miner's damage
# ---------------------------------------------------------------------------

def wohler_cycles_to_failure(
    dod: float,
    reference_cycles: float = 3000.0,
    exponent: float = 2.27,
) -> float:
    """Modified Wöhler S-N power law for lithium-ion cells.

    N(DoD) = N_ref × DoD^(-β)

    At shallow DoD the cell survives far more cycles; at deep DoD it
    wears out quickly.  For LFP chemistry with β ≈ 2.27:
      - 100% DoD → 3,000 cycles
      -  50% DoD → 3,000 × 0.5^(-2.27) ≈ 14,500 cycles
      -  10% DoD → 3,000 × 0.1^(-2.27) ≈ 558,000 cycles

    Args:
        dod: Depth of Discharge as a fraction in (0, 1].
        reference_cycles: Cycles to 80% SoH at 100% DoD.
        exponent: Wöhler exponent (β).  Higher = steeper deep-cycle penalty.

    Returns:
        Estimated cycles to failure at the given DoD.
        Returns ``inf`` for zero or negative DoD.
    """
    if dod <= 0.0:
        return math.inf
    return reference_cycles * (dod ** (-exponent))


def cycle_damage(
    dod: float,
    count: float,
    reference_cycles: float = 3000.0,
    exponent: float = 2.27,
) -> float:
    """Palmgren-Miner damage fraction for one cycle or half-cycle.

    damage = count / N(DoD)

    Args:
        dod: Depth of Discharge.
        count: 1.0 for full cycle, 0.5 for half-cycle.
        reference_cycles: Wöhler reference at 100% DoD.
        exponent: Wöhler exponent.

    Returns:
        Damage fraction ∈ [0, 1].  When cumulative damage reaches 1.0
        the cell has reached its theoretical end-of-life (80% SoH).
    """
    n_fail = wohler_cycles_to_failure(dod, reference_cycles, exponent)
    if math.isinf(n_fail):
        return 0.0
    return count / n_fail


# ---------------------------------------------------------------------------
# Turning-point extraction
# ---------------------------------------------------------------------------

def extract_turning_points(series: List[float]) -> List[float]:
    """Extract local peaks and valleys from a time series.

    Monotonic runs and plateaus are compressed; the first and last
    values are always retained.

    Args:
        series: Raw signal (e.g. SoC values over time).

    Returns:
        Ordered list of turning-point values.
    """
    if len(series) < 2:
        return list(series)

    # Remove consecutive duplicates first
    deduped: List[float] = [series[0]]
    for v in series[1:]:
        if v != deduped[-1]:
            deduped.append(v)

    if len(deduped) < 3:
        return deduped

    # Keep points where the direction changes
    turning: List[float] = [deduped[0]]
    for i in range(1, len(deduped) - 1):
        d_prev = deduped[i] - deduped[i - 1]
        d_next = deduped[i + 1] - deduped[i]
        if d_prev * d_next < 0:          # sign change → peak or valley
            turning.append(deduped[i])
    turning.append(deduped[-1])

    return turning


# ---------------------------------------------------------------------------
# Full-history Rainflow counting (batch)
# ---------------------------------------------------------------------------

def rainflow_count(
    series: List[float],
    min_depth: float = 0.001,
    reference_cycles: float = 3000.0,
    exponent: float = 2.27,
) -> List[FatigueCycle]:
    """ASTM E1049-85 four-point Rainflow counting on a complete signal.

    Processes the full SoC history and returns every identified full
    cycle and residual half-cycle, each annotated with its Miner's
    damage contribution.

    Algorithm (four-point method):
        While the stack has ≥ 4 points, consider the last four
        (A, B, C, D).  The inner range |C − B| is compared against
        the two outer ranges |B − A| and |D − C|.  If the inner
        range is ≤ both outer ranges, then B–C form a closed full
        cycle; remove B and C and repeat.

    Args:
        series: SoC time series.
        min_depth: Ignore cycles shallower than this (noise filter).
        reference_cycles: Wöhler N_ref.
        exponent: Wöhler β.

    Returns:
        List of ``FatigueCycle`` instances.
    """
    points = extract_turning_points(series)
    cycles: List[FatigueCycle] = []
    stack: List[float] = []

    for point in points:
        stack.append(point)

        # Try to extract closed cycles
        while len(stack) >= 4:
            a, b, c, d = stack[-4], stack[-3], stack[-2], stack[-1]
            r_inner = abs(c - b)
            r_left = abs(b - a)
            r_right = abs(d - c)

            if r_inner <= r_left and r_inner <= r_right:
                # B–C is a closed full cycle
                if r_inner >= min_depth:
                    dmg = cycle_damage(r_inner, 1.0, reference_cycles, exponent)
                    cycles.append(FatigueCycle(
                        depth=r_inner,
                        mean=(b + c) / 2.0,
                        count=1.0,
                        damage=dmg,
                    ))
                # Remove inner pair (B and C)
                del stack[-3]   # was C, now after del it's the old B position
                del stack[-2]   # removes old B
            else:
                break

    # Residual half-cycles from whatever remains on the stack
    for i in range(len(stack) - 1):
        depth = abs(stack[i + 1] - stack[i])
        if depth >= min_depth:
            dmg = cycle_damage(depth, 0.5, reference_cycles, exponent)
            cycles.append(FatigueCycle(
                depth=depth,
                mean=(stack[i] + stack[i + 1]) / 2.0,
                count=0.5,
                damage=dmg,
            ))

    return cycles


# ---------------------------------------------------------------------------
# Online (streaming) Rainflow counter
# ---------------------------------------------------------------------------

class OnlineRainflowCounter:
    """Streaming Rainflow counter for real-time SoC tracking.

    Maintains a stack of turning points and extracts closed cycles
    incrementally as new SoC samples arrive.  Used inside the
    ``Battery`` class for online degradation tracking during simulation.

    The algorithm is identical to the batch ``rainflow_count`` but
    processes one sample at a time, returning incremental damage after
    each call to ``record()``.
    """

    def __init__(
        self,
        min_depth: float = 0.001,
        reference_cycles: float = 3000.0,
        wohler_exponent: float = 2.27,
    ):
        self.min_depth = min_depth
        self.reference_cycles = reference_cycles
        self.wohler_exponent = wohler_exponent

        # Internal state
        self._stack: List[float] = []
        self._prev_value: float | None = None
        self._prev_direction: int = 0   # +1 rising, −1 falling, 0 unknown

        # Cumulative outputs
        self.cumulative_damage: float = 0.0
        self.closed_cycles: List[FatigueCycle] = []
        self.total_full_cycle_equivalents: float = 0.0

    # -- lifecycle --

    def reset(self) -> None:
        """Clear all state for a new episode."""
        self._stack.clear()
        self._prev_value = None
        self._prev_direction = 0
        self.cumulative_damage = 0.0
        self.closed_cycles.clear()
        self.total_full_cycle_equivalents = 0.0

    # -- core API --

    def record(self, soc: float) -> float:
        """Record a new SoC sample and return incremental damage.

        Call this once per simulation time step with the current SoC.
        Turning points are detected automatically; closed cycles are
        extracted and their damage accumulated.

        Args:
            soc: Current State of Charge in [0, 1].

        Returns:
            Incremental Miner's damage fraction from any cycles that
            closed on this sample.  Usually 0.0 (most steps don't
            close a cycle).
        """
        # First sample ever
        if self._prev_value is None:
            self._prev_value = soc
            self._stack.append(soc)
            return 0.0

        delta = soc - self._prev_value
        if abs(delta) < 1e-10:
            return 0.0                   # no movement

        direction = 1 if delta > 0 else -1

        if self._prev_direction == 0:
            # Second sample: establish initial direction
            self._prev_direction = direction
            self._prev_value = soc
            self._stack.append(soc)
            return 0.0

        if direction == self._prev_direction:
            # Continuing same monotonic run → update tip of stack
            self._stack[-1] = soc
            self._prev_value = soc
            return 0.0

        # Direction reversed → previous value was a turning point
        # (it's already at stack[-1]).  Push new value.
        self._stack.append(soc)
        self._prev_value = soc
        self._prev_direction = direction

        # Try to extract closed cycles (four-point method)
        return self._extract_cycles()

    # -- internals --

    def _extract_cycles(self) -> float:
        """Try to pop closed cycles from the stack. Return incremental damage."""
        incremental = 0.0

        while len(self._stack) >= 4:
            a, b, c, d = self._stack[-4], self._stack[-3], self._stack[-2], self._stack[-1]
            r_inner = abs(c - b)
            r_left = abs(b - a)
            r_right = abs(d - c)

            if r_inner <= r_left and r_inner <= r_right:
                if r_inner >= self.min_depth:
                    dmg = cycle_damage(
                        r_inner, 1.0,
                        self.reference_cycles,
                        self.wohler_exponent,
                    )
                    cyc = FatigueCycle(
                        depth=r_inner,
                        mean=(b + c) / 2.0,
                        count=1.0,
                        damage=dmg,
                    )
                    self.closed_cycles.append(cyc)
                    self.cumulative_damage += dmg
                    self.total_full_cycle_equivalents += 1.0
                    incremental += dmg

                # Remove inner pair
                del self._stack[-3]
                del self._stack[-2]
            else:
                break

        return incremental

    def finalize_residuals(self) -> float:
        """Count residual half-cycles at the end of an episode.

        Call this after the last ``record()`` of an episode to account
        for any unclosed swings remaining on the stack.

        Returns:
            Total damage from residual half-cycles.
        """
        residual_damage = 0.0
        for i in range(len(self._stack) - 1):
            depth = abs(self._stack[i + 1] - self._stack[i])
            if depth >= self.min_depth:
                dmg = cycle_damage(
                    depth, 0.5,
                    self.reference_cycles,
                    self.wohler_exponent,
                )
                self.closed_cycles.append(FatigueCycle(
                    depth=depth,
                    mean=(self._stack[i] + self._stack[i + 1]) / 2.0,
                    count=0.5,
                    damage=dmg,
                ))
                self.cumulative_damage += dmg
                self.total_full_cycle_equivalents += 0.5
                residual_damage += dmg
        return residual_damage

    # -- derived quantities --

    @property
    def state_of_health(self) -> float:
        """Estimated SoH as ``1 − cumulative_damage``, clamped to [0, 1]."""
        return max(0.0, min(1.0, 1.0 - self.cumulative_damage))

    def dollar_cost(
        self,
        replacement_cost_per_mwh: float,
        capacity_mwh: float,
    ) -> float:
        """Total dollar cost of accumulated degradation.

        cost = cumulative_damage × replacement_cost × capacity

        When cumulative_damage = 1.0, the entire battery replacement
        cost has been consumed.

        Args:
            replacement_cost_per_mwh: USD per MWh of battery capacity.
            capacity_mwh: Total battery capacity in MWh.

        Returns:
            Cumulative wear cost in USD.
        """
        return self.cumulative_damage * replacement_cost_per_mwh * capacity_mwh
