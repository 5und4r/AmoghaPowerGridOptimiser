"""Unit tests for ASTM E1049-85 Rainflow Cycle Counting and Electrochemical Fatigue."""

import math
import unittest
from src.environment.degradation import (
    extract_turning_points,
    wohler_cycles_to_failure,
    cycle_damage,
    rainflow_count,
    OnlineRainflowCounter,
)


class TestRainflowCounting(unittest.TestCase):
    """Test suite for ASTM E1049-85 cycle counting and degradation math."""

    def test_extract_turning_points(self):
        # Monotonic ramp up then down
        signal = [0.1, 0.2, 0.3, 0.4, 0.3, 0.2, 0.1]
        tp = extract_turning_points(signal)
        self.assertEqual(tp, [0.1, 0.4, 0.1])

        # Plateaus should be compressed
        signal_with_plateau = [0.2, 0.5, 0.5, 0.5, 0.1]
        tp_plateau = extract_turning_points(signal_with_plateau)
        self.assertEqual(tp_plateau, [0.2, 0.5, 0.1])

    def test_fatigue_cycles_to_failure(self):
        # Deeper DoD must yield strictly fewer cycles to failure
        cycles_100 = wohler_cycles_to_failure(dod=1.0, reference_cycles=3000.0, exponent=2.27)
        cycles_50 = wohler_cycles_to_failure(dod=0.5, reference_cycles=3000.0, exponent=2.27)
        cycles_10 = wohler_cycles_to_failure(dod=0.1, reference_cycles=3000.0, exponent=2.27)

        self.assertAlmostEqual(cycles_100, 3000.0, delta=1.0)
        self.assertGreater(cycles_50, cycles_100)
        self.assertGreater(cycles_10, cycles_50)
        self.assertTrue(math.isinf(wohler_cycles_to_failure(0.0)))

    def test_single_full_cycle(self):
        # 1.0 -> 0.0 -> 1.0 represents a complete 100% full cycle
        signal = [1.0, 0.5, 0.0, 0.5, 1.0]
        cycles = rainflow_count(signal, min_depth=0.001)

        total_full_equivalents = sum(c.count for c in cycles)
        self.assertGreaterEqual(total_full_equivalents, 1.0)

        # Total damage should equal 1 / 3000
        total_damage = sum(c.damage for c in cycles)
        expected_damage = 1.0 / 3000.0
        self.assertAlmostEqual(total_damage, expected_damage, places=5)

    def test_micro_cycle_inside_large_cycle(self):
        # A large cycle with an embedded sub-cycle: 1.0 -> 0.2 -> 0.5 -> 0.2 -> 0.0 -> 1.0
        signal = [1.0, 0.2, 0.5, 0.2, 0.0, 1.0]
        cycles = rainflow_count(signal, min_depth=0.001)

        # There should be an embedded sub-cycle of range 0.3 (|0.5 - 0.2|)
        ranges = [round(c.depth, 3) for c in cycles]
        self.assertIn(0.3, ranges)

    def test_online_streaming_counter(self):
        counter = OnlineRainflowCounter(min_depth=0.001, reference_cycles=3000.0, wohler_exponent=2.27)
        signal = [0.5, 0.2, 0.8, 0.2, 0.8, 0.5]

        for val in signal:
            counter.record(val)
        counter.finalize_residuals()

        self.assertGreater(counter.cumulative_damage, 0.0)
        self.assertLess(counter.state_of_health, 1.0)
        self.assertGreater(counter.state_of_health, 0.0)

        # Dollar cost check: $150k/MWh * 10 MWh = $1.5M total replacement
        cost = counter.dollar_cost(replacement_cost_per_mwh=150_000.0, capacity_mwh=10.0)
        self.assertAlmostEqual(cost, counter.cumulative_damage * 1_500_000.0, places=2)


if __name__ == "__main__":
    unittest.main()
