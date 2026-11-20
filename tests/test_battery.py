"""Unit tests for Cyber-Physical Battery Digital Twin and Gymnasium Environment."""

import unittest
import numpy as np

from src.environment.battery import Battery, BatteryConfig
from src.environment.battery_env import BatteryArbitrageEnv, compute_step_attribution


class TestBatteryPhysics(unittest.TestCase):
    """Test suite for physical battery dynamics, efficiency losses, and HVAC chiller."""

    def setUp(self):
        self.cfg = BatteryConfig(
            capacity_mwh=10.0,
            max_power_mw=2.5,
            round_trip_efficiency=0.88,
            soc_min=0.05,
            soc_max=0.95,
            initial_soc=0.50,
        )
        self.battery = Battery(self.cfg)

    def test_initialization(self):
        self.battery.reset()
        self.assertEqual(self.battery.soc, 0.50)
        self.assertAlmostEqual(self.battery.eta, np.sqrt(0.88), places=5)
        self.assertEqual(self.battery.cumulative_throughput_mwh, 0.0)

    def test_charging_efficiency_losses(self):
        # Charging 2.5 MW for 0.25h draws 0.625 MWh from grid
        # Internal energy added = 0.625 * eta MWh
        self.battery.reset(initial_soc=0.50)
        res = self.battery.step(
            target_power_mw=-2.5,  # charging is negative
            reserve_mw=0.0,
            ambient_temp_c=25.0,
            dt_hours=0.25,
        )
        eta = np.sqrt(0.88)
        expected_added_soc = (2.5 * eta * 0.25) / 10.0
        self.assertAlmostEqual(res["soc"], 0.50 + expected_added_soc, places=5)
        self.assertFalse(res["is_clamped"])

    def test_discharging_efficiency_losses(self):
        # Discharging 2.5 MW for 0.25h delivers 0.625 MWh to grid
        # Internal energy consumed = 0.625 / eta MWh
        self.battery.reset(initial_soc=0.50)
        res = self.battery.step(
            target_power_mw=2.5,  # discharging is positive
            reserve_mw=0.0,
            ambient_temp_c=25.0,
            dt_hours=0.25,
        )
        eta = np.sqrt(0.88)
        expected_consumed_soc = (2.5 * 0.25) / (eta * 10.0)
        self.assertAlmostEqual(res["soc"], 0.50 - expected_consumed_soc, places=5)
        self.assertFalse(res["is_clamped"])

    def test_full_battery_charging_clamping(self):
        # Battery at max SoC cannot accept full charge
        self.battery.reset(initial_soc=0.95)
        res = self.battery.step(
            target_power_mw=-2.5,
            reserve_mw=0.0,
            ambient_temp_c=25.0,
            dt_hours=0.25,
        )
        self.assertAlmostEqual(res["soc"], 0.95, places=5)
        self.assertAlmostEqual(res["actual_power_mw"], 0.0, places=5)
        self.assertTrue(res["is_clamped"])

    def test_empty_battery_discharging_clamping(self):
        # Battery at min SoC cannot discharge
        self.battery.reset(initial_soc=0.05)
        res = self.battery.step(
            target_power_mw=2.5,
            reserve_mw=0.0,
            ambient_temp_c=25.0,
            dt_hours=0.25,
        )
        self.assertAlmostEqual(res["soc"], 0.05, places=5)
        self.assertAlmostEqual(res["actual_power_mw"], 0.0, places=5)
        self.assertTrue(res["is_clamped"])

    def test_reserve_headroom_clamping(self):
        # Committing 1.5 MW reserve must limit dispatch to 1.0 MW
        self.battery.reset(initial_soc=0.50)
        res = self.battery.step(
            target_power_mw=2.5,
            reserve_mw=1.5,
            ambient_temp_c=25.0,
            dt_hours=0.25,
        )
        self.assertAlmostEqual(res["reserve_committed_mw"], 1.5, places=5)
        self.assertAlmostEqual(res["actual_power_mw"], 1.0, places=5)
        self.assertTrue(res["is_clamped"])

    def test_yaml_config_loading(self):
        import yaml
        with open("configs/battery_config.yaml", "r") as f:
            raw_cfg = yaml.safe_load(f)
        cfg = BatteryConfig.from_yaml_dict(raw_cfg)
        self.assertEqual(cfg.capacity_mwh, 10.0)
        self.assertEqual(cfg.max_power_mw, 2.5)
        self.assertEqual(cfg.round_trip_efficiency, 0.88)
        self.assertAlmostEqual(cfg.eta_one_way, np.sqrt(0.88), places=5)
        self.assertEqual(cfg.usable_capacity_mwh, 9.0)  # (0.95 - 0.05) * 10 MWh

    def test_hvac_draw_increases_with_ambient_heat(self):
        # High ambient temp (40 C) must incur higher HVAC parasitic draw than 20 C
        self.battery.reset(initial_soc=0.50)
        res_hot = self.battery.step(
            target_power_mw=0.0,
            reserve_mw=0.0,
            ambient_temp_c=40.0,
            dt_hours=0.25,
        )

        self.battery.reset(initial_soc=0.50)
        res_cool = self.battery.step(
            target_power_mw=0.0,
            reserve_mw=0.0,
            ambient_temp_c=20.0,
            dt_hours=0.25,
        )
        self.assertGreater(res_hot["hvac_power_mw"], res_cool["hvac_power_mw"])


class TestGymnasiumEnvironment(unittest.TestCase):
    """Test suite for Farama Gymnasium environment interface and XAI contracts."""

    def setUp(self):
        self.env = BatteryArbitrageEnv(forecast_horizon=24, episode_length=96)

    def test_reset_shape_and_types(self):
        obs, info = self.env.reset(seed=42)
        # 7 fixed + 2 * 24 forecast features = 55 dimensions
        expected_dim = 7 + (2 * 24)
        self.assertEqual(obs.shape, (expected_dim,))
        self.assertEqual(obs.dtype, np.float32)
        self.assertIn("soc", info)
        self.assertIn("step_attribution", info)

    def test_step_contract(self):
        self.env.reset(seed=42)
        # Action: [discharge 50%, reserve 30%] -> sum = 0.8 <= 1.0
        action = np.array([0.5, 0.3], dtype=np.float32)
        obs, reward, terminated, truncated, info = self.env.step(action)

        self.assertEqual(obs.shape, (55,))
        self.assertIsInstance(reward, float)
        self.assertFalse(terminated)
        self.assertFalse(truncated)
        self.assertIn("step_spot_revenue", info)
        self.assertIn("step_reserve_revenue", info)
        self.assertIn("step_degradation_cost", info)
        self.assertIn("step_attribution", info)

    def test_inverter_limit_normalization(self):
        self.env.reset(seed=42)
        # Sum of magnitudes: 0.8 + 0.6 = 1.4 > 1.0
        # Should be proportionally scaled to 0.8/1.4 and 0.6/1.4
        action = np.array([0.8, 0.6], dtype=np.float32)
        obs, reward, terminated, truncated, info = self.env.step(action)
        actual_power = info["actual_power_mw"]
        reserve_mw = info["reserve_committed_mw"]
        self.assertLessEqual(abs(actual_power) + reserve_mw, 2.5001)

    def test_backwards_compatible_1d_action(self):
        self.env.reset(seed=42)
        # Passing 1-D scalar action (e.g. standard single-market dispatch)
        action_1d = np.array([0.4], dtype=np.float32)
        obs, reward, terminated, truncated, info = self.env.step(action_1d)
        self.assertEqual(info["reserve_committed_mw"], 0.0)
        self.assertAlmostEqual(info["actual_power_mw"], 0.4 * 2.5, places=5)

    def test_xai_attribution_dimensions(self):
        obs, info = self.env.reset(seed=42)
        attr = info["step_attribution"]
        expected_keys = [
            "spot_price_signal",
            "evening_peak_opportunity",
            "solar_absorption_potential",
            "soc_charge_headroom",
            "soc_discharge_headroom",
            "thermal_stress",
            "reserve_attractiveness",
        ]
        for key in expected_keys:
            self.assertIn(key, attr)
            self.assertIsInstance(attr[key], float)

    def test_full_episode_rollout(self):
        self.env.reset(seed=123)
        for step in range(96):
            action = np.array([0.2, 0.1], dtype=np.float32)
            obs, reward, terminated, truncated, info = self.env.step(action)
            if step < 95:
                self.assertFalse(terminated)
            else:
                self.assertTrue(terminated)
        self.assertEqual(self.env.current_step, 96)


if __name__ == "__main__":
    unittest.main()
