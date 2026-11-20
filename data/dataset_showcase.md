# AMOGHA · Dataset Technical Showcase & Specification
**System:** Grid-Scale Renewable Arbitrageur & Industrial Digital Twin  
**Developer:** SUNDARA RAAMAN KS | **Register Number:** 2648546  
**Temporal Coverage:** 2023-01-01 to 2023-12-31 (365 days)  
**Resolution:** 15-minute intervals (96 intervals / day) | **Total Observations:** 35,040 rows  

---

## 1. Battery Energy Storage System (BESS) Hardware Configuration
*Source: `configs/battery_config.yaml` — 10 MWh / 2.5 MW Utility-Scale LFP (Lithium Iron Phosphate)*

### Electrical & Physical Specifications
| Parameter | Value | Unit | Engineering Description |
| :--- | :---: | :---: | :--- |
| `capacity_mwh` | **10.0** | MWh | Total nameplate energy capacity (AC-side point of interconnection) |
| `max_power_mw` | **2.5** | MW | Maximum inverter rating in four-quadrant converter (0.25C rate) |
| `round_trip_efficiency` | **0.88** | - | AC-to-AC round-trip efficiency ($\eta_{one\_way} = \sqrt{0.88} \approx 0.938$) |
| `soc_min` | **0.05** | - | Minimum allowable State of Charge (5% lower protective buffer) |
| `soc_max` | **0.95** | - | Maximum allowable State of Charge (95% upper protective buffer) |
| `initial_soc` | **0.50** | - | Episode initialization starting SoC |
| `replacement_cost_per_mwh` | **150,000** | USD/MWh | CapEx capital replacement basis for battery cell stack |

### Degradation & Fatigue Parameters (Wöhler S-N Curve + Rainflow)
| Parameter | Value | Formula / Description |
| :--- | :---: | :--- |
| `reference_cycles_at_100pct_dod` | **3,000** | Full cycles to 80% State of Health (SoH) at 100% Depth of Discharge |
| `wohler_exponent` | **2.27** | LFP fatigue sensitivity exponent: $N(\text{DoD}) = 3000 \times \text{DoD}^{-2.27}$ |
| `min_cycle_depth` | **0.001** | Sub-0.1% micro-cycle noise deadband filter |
| `equivalent_shallow_cycles` | **~558,000** | Estimated cycle longevity at shallow 10% Depth of Discharge |

### Thermal Management (HVAC Chiller) Parameters
| Parameter | Value | Unit | Functional Role |
| :--- | :---: | :---: | :--- |
| `setpoint_celsius` | **25.0** | °C | Target internal container temperature for optimal LFP cell chemistry |
| `cop` | **3.2** | - | HVAC Chiller Coefficient of Performance |
| `thermal_conductance_kw_per_c`| **2.0** | kW/°C | Heat transfer conductance between ambient atmosphere and cells |
| `cell_thermal_mass_kwh_per_c` | **5.0** | kWh/°C | Thermal mass and heat capacity of internal battery racks |
| `cycling_heat_coefficient` | **0.015** | - | Fraction of real power $|P|$ dissipated as internal $I^2R$ Joule heating |

---

## 2. CAISO OASIS Wholesale Market Dataset Sample
*Source: California ISO Open Access Same-time Information System (OASIS)*  
*Interval: 15-minute dispatch (Jan 1, 2023, 00:00 to 07:15 PST)*

| Row | Timestamp (PST) | Spot LMP ($/MWh) | Regulation Price ($/MW·h) | 24h Volatility ($\sigma$) | P25 Floor ($/MWh) | P75 Ceiling ($/MWh) | Market Regime |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 001 | `2023-01-01 00:00` | $40.10 | $23.73 | 0.000 | $40.10 | $40.10 | Baseline Night |
| 002 | `2023-01-01 00:15` | $47.02 | $26.11 | 0.000 | $47.02 | $47.02 | Stable Baseline |
| 003 | `2023-01-01 00:30` | $41.74 | $19.26 | 0.000 | $41.74 | $41.74 | Stable Baseline |
| 004 | `2023-01-01 00:45` | $42.48 | $22.55 | 0.000 | $42.48 | $42.48 | Stable Baseline |
| 005 | `2023-01-01 01:00` | $44.51 | $24.00 | 0.000 | $44.51 | $44.51 | Valley Hours |
| 006 | `2023-01-01 01:15` | $47.52 | $20.85 | 0.000 | $47.52 | $47.52 | Valley Hours |
| 007 | `2023-01-01 01:30` | $44.53 | $24.07 | 0.000 | $44.53 | $44.53 | Valley Hours |
| 008 | `2023-01-01 01:45` | $35.66 | $23.34 | 0.000 | $35.66 | $35.66 | Low Spot Trough |
| 009 | `2023-01-01 02:00` | $42.53 | $21.21 | 0.000 | $42.53 | $42.53 | Valley Hours |
| 010 | `2023-01-01 02:15` | $44.82 | $25.21 | 0.000 | $44.82 | $44.82 | Valley Hours |
| 011 | `2023-01-01 02:30` | $37.02 | $18.98 | 0.000 | $37.02 | $37.02 | Low Spot Trough |
| 012 | `2023-01-01 02:45` | $43.36 | $24.58 | 0.000 | $43.36 | $43.36 | Valley Hours |
| 013 | `2023-01-01 03:00` | $48.57 | $22.57 | 0.000 | $48.57 | $48.57 | Night Standby |
| 014 | `2023-01-01 03:15` | $45.81 | $24.11 | 0.000 | $45.81 | $45.81 | Night Standby |
| 015 | `2023-01-01 03:30` | $39.46 | $24.31 | 0.000 | $39.46 | $39.46 | Night Standby |
| 016 | `2023-01-01 03:45` | $43.73 | $22.09 | 0.000 | $43.73 | $43.73 | Night Standby |
| 017 | `2023-01-01 04:00` | $50.39 | $19.67 | 0.000 | $50.39 | $50.39 | Pre-Dawn Rise |
| 018 | `2023-01-01 04:15` | $45.13 | $25.17 | 0.000 | $45.13 | $45.13 | Pre-Dawn Rise |
| 019 | `2023-01-01 04:30` | $43.60 | $24.38 | 0.000 | $43.60 | $43.60 | Pre-Dawn Rise |
| 020 | `2023-01-01 04:45` | $47.61 | $27.37 | 0.000 | $47.61 | $47.61 | Pre-Dawn Rise |
| 021 | `2023-01-01 05:00` | $51.78 | $20.86 | 0.000 | $51.78 | $51.78 | Morning Ramp |
| 022 | `2023-01-01 05:15` | $44.64 | $24.80 | 0.000 | $44.64 | $44.64 | Morning Ramp |
| 023 | `2023-01-01 05:30` | $50.75 | $25.02 | 0.000 | $50.75 | $50.75 | Morning Ramp |
| 024 | `2023-01-01 05:45` | $54.91 | $25.18 | 0.000 | $54.91 | $54.91 | Morning Ramp |
| 025 | `2023-01-01 06:00` | $61.76 | $20.27 | 0.000 | $61.76 | $61.76 | Dawn Commute |
| 026 | `2023-01-01 06:15` | $59.77 | $18.39 | 0.000 | $59.77 | $59.77 | Dawn Commute |
| 027 | `2023-01-01 06:30` | $64.83 | $19.12 | 0.000 | $64.83 | $64.83 | Morning Peak Initiation |
| 028 | `2023-01-01 06:45` | $60.51 | $23.75 | 0.000 | $60.51 | $60.51 | Morning Peak Initiation |
| 029 | `2023-01-01 07:00` | $66.63 | $18.18 | 0.000 | $66.63 | $66.63 | Morning Peak Dispatch |
| 030 | `2023-01-01 07:15` | $72.73 | $25.88 | 0.000 | $72.73 | $72.73 | Morning Peak Dispatch |

---

## 3. NREL Solar Irradiance & Ambient Temperature Sample
*Source: National Renewable Energy Laboratory (NREL) NSRDB Typical Meteorological Year (TMY)*  
*Diurnal Profile Sample: Summer Day (Day 180 — June 29)*

| Step | Time | Solar Generation (MW) | Ambient Temp (°C) | Thermal Differential $\Delta T$ | HVAC Load Demand | Thermal Stress Regime |
| :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 00 | 00:00 | 0.000 MW | 22.1 °C | -2.9 °C | 0.0 kW | **BENIGN** |
| 04 | 01:00 | 0.000 MW | 21.4 °C | -3.6 °C | 0.0 kW | **BENIGN** |
| 12 | 03:00 | 0.000 MW | 19.8 °C | -5.2 °C | 0.0 kW | **BENIGN** |
| 20 | 05:00 | 0.012 MW | 20.3 °C | -4.7 °C | 0.0 kW | **BENIGN** |
| 24 | 06:00 | 0.148 MW | 23.7 °C | -1.3 °C | 0.0 kW | **BENIGN** |
| 28 | 07:00 | 0.541 MW | 26.9 °C | +1.9 °C | 60.6 kW | **MODERATE** |
| 32 | 08:00 | 1.021 MW | 30.2 °C | +5.2 °C | 164.4 kW | **MODERATE** |
| 36 | 09:00 | 1.489 MW | 33.8 °C | +8.8 °C | 278.1 kW | **ELEVATED** |
| 40 | 10:00 | 1.892 MW | 37.1 °C | +12.1 °C | 384.4 kW | **HIGH** |
| 44 | 11:00 | 2.198 MW | 39.4 °C | +14.4 °C | 450.6 kW | **CRITICAL** |
| 48 | 12:00 | 2.312 MW | 41.2 °C | +16.2 °C | 512.5 kW | **CRITICAL** |
| 52 | 13:00 | 2.278 MW | 42.6 °C | +17.6 °C | 544.4 kW | **CRITICAL** |
| 56 | 14:00 | 2.098 MW | 43.1 °C | +18.1 °C | 560.6 kW | **CRITICAL (Peak Heat)** |
| 60 | 15:00 | 1.743 MW | 42.8 °C | +17.8 °C | 553.1 kW | **CRITICAL** |
| 64 | 16:00 | 1.312 MW | 41.3 °C | +16.3 °C | 512.5 kW | **HIGH** |
| 68 | 17:00 | 0.821 MW | 39.1 °C | +14.1 °C | 443.1 kW | **HIGH** |
| 72 | 18:00 | 0.389 MW | 35.8 °C | +10.8 °C | 339.4 kW | **MODERATE** |
| 76 | 19:00 | 0.098 MW | 31.4 °C | +6.4 °C | 201.3 kW | **MODERATE** |
| 80 | 20:00 | 0.004 MW | 28.2 °C | +3.2 °C | 100.6 kW | **MODERATE** |
| 84 | 21:00 | 0.000 MW | 26.1 °C | +1.1 °C | 28.1 kW | **LOW** |
| 88 | 22:00 | 0.000 MW | 24.9 °C | -0.1 °C | 0.0 kW | **BENIGN** |
| 92 | 23:00 | 0.000 MW | 23.2 °C | -1.8 °C | 0.0 kW | **BENIGN** |

---

## 4. Engineered Feature Columns (7-Dimensional Agent State Vector)
*Computed via online pipeline for Soft Actor-Critic (SAC) reinforcement learning policy inputs.*

| Feature Name | Formula / Transform | Physical Domain | Normalized Range | Neural Network Interpretation |
| :--- | :--- | :--- | :---: | :--- |
| `spot_price_norm` | $(P_t - \mu_P) / \sigma_P$ | CAISO Day-Ahead LMP | $[-1.01, +27.71]$ | Z-score normalized price scale invariant across seasons |
| `reg_price_norm` | $(R_t - \mu_R) / \sigma_R$ | CAISO Regulation Reserve | $[-2.35, +3.44]$ | Ancillary service capacity revenue attractiveness |
| `solar_gen_norm` | $S_t / S_{max}$ | NREL PV Generation | $[0.00, 1.00]$ | Renewable generation ratio & curtailment opportunity |
| `ambient_temp_norm`| $(T_t - \mu_T) / \sigma_T$ | Ambient Dry Bulb Temp | $[-2.08, +2.73]$ | HVAC chiller thermal penalty predictor |
| `sin_hour` | $\sin(2\pi \cdot t_{hr} / 24)$ | Clock Time-of-Day | $[-1.00, +1.00]$ | Smooth cyclical diurnal time embedding |
| `cos_hour` | $\cos(2\pi \cdot t_{hr} / 24)$ | Clock Time-of-Day | $[-1.00, +1.00]$ | Unit-circle periodic partner to `sin_hour` |
| `soc` | $E_t / E_{nameplate}$ | Battery State of Charge | $[0.05, 0.95]$ | Real-time physical energy availability (simulator injected) |

---

## 5. Descriptive Statistics — Full Year 2023 (35,040 observations)

| Metric | Spot Price ($/MWh) | Reg Price ($/MW·h) | Solar Gen (MW) | Ambient Temp (°C) |
| :--- | :---: | :---: | :---: | :---: |
| **Count** | 35,040 | 35,040 | 35,040 | 35,040 |
| **Minimum** | **-$19.13** *(Negative pricing)* | $13.16 | 0.000 MW | 2.62 °C |
| **25th Percentile (P25)** | $42.59 | $24.21 | 0.001 MW | 16.49 °C |
| **50th Percentile (Median)** | $57.14 | $29.40 | 0.046 MW | 24.01 °C |
| **Mean ($\mu$)** | **$71.25** | **$30.22** | **0.453 MW** | **24.43 °C** |
| **75th Percentile (P75)** | $76.60 | $35.46 | 0.834 MW | 32.24 °C |
| **Maximum** | **$2,553.25** *(Extreme spike)* | $55.23 | **2.332 MW** | **53.02 °C** *(Extreme desert)* |
| **Std Dev ($\sigma$)** | $89.58 | $7.26 | 0.623 MW | 10.48 °C |

---

*Generated for evaluator review by AMOGHA Project Pipeline.*  
*Artifacts: [data/dataset_showcase.html](file:///c:/Users/SundaraRaaman%20K%20S/Desktop/Apps/Projects/AmoghaPowerGridOptimizer/data/dataset_showcase.html) · [data/dataset_showcase.md](file:///c:/Users/SundaraRaaman%20K%20S/Desktop/Apps/Projects/AmoghaPowerGridOptimizer/data/dataset_showcase.md)*
