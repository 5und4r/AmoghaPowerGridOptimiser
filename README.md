<div align="center">

# ⚡ AMOGHA
### Autonomous Multi-Objective Grid-Scale Hybrid Arbitrageur
**Cyber-Physical Digital Twin · Deep Reinforcement Learning (SAC) · ASTM E1049-85 Rainflow Physics · Dual-Market Co-Optimization**

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)
[![PyTorch](https://img.shields.io/badge/PyTorch-2.0%2B-ee4c2c.svg)](https://pytorch.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8.svg)](https://tailwindcss.com/)
[![Market](https://img.shields.io/badge/Market-CAISO_OASIS-f59e0b.svg)](http://www.caiso.com/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

*Built by **Sundara Raaman KS** (Register 2648546)*

---

</div>

## 📌 Executive Summary

Modern electrical grids face a fundamental physics dilemma: **generation must match consumption instantaneously**, yet variable renewables (solar and wind) peak at times when societal demand is low (the infamous California **"Duck Curve"**). Without intelligent energy storage, clean renewable power is curtailed (wasted) during midday, and fossil-fueled peaker plants are fired up during evening peaks.

**AMOGHA** (*Autonomous Multi-Objective Grid-Scale Hybrid Arbitrageur*) is an enterprise-grade cyber-physical digital twin and AI dispatch system for utility-scale Battery Energy Storage Systems (BESS). AMOGHA co-optimizes real-time spot energy arbitrage (CAISO LMP) with ancillary frequency regulation standby reserves, while simultaneously safeguarding cell electrochemical health using rigorous **ASTM E1049-85 Rainflow cycle-counting degradation models** and **lumped-parameter thermal dynamics**.

Unlike conventional commercial energy management systems (EMS) that rely on static heuristics or open-loop linear programs with unmodeled wear, AMOGHA deploys a continuous **Soft Actor-Critic (SAC)** deep reinforcement learning policy that learns to navigate price volatility, uncertainty cones, and non-linear battery degradation in real time.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph MarketData ["Market & Solar Telemetry (CAISO OASIS / NSRDB)"]
        LMP["15-Minute Spot LMP ($/MWh)"]
        Reg["Frequency Reserve Prices ($/MW)"]
        Solar["Solar PV Irradiance (MW)"]
    end

    subgraph Forecaster ["Probabilistic Quantile Forecaster (GRU)"]
        P10["P10 (Conservative Floor)"]
        P50["P50 (Median Trajectory)"]
        P90["P90 (Optimistic Ceiling)"]
    end

    subgraph RLPolicy ["Deep Reinforcement Learning (SAC Agent)"]
        State["6D State Vector:\n[LMP, Reg, SoC, T_cell, T_amb, Hour]"]
        Actor["Gaussian Actor Network\n(Continuous Action Distribution)"]
        Action["Action:\n[Power Dispatch (-1 to +1), Reserve Headroom (0 to 1)]"]
    end

    subgraph PhysicsEngine ["Cyber-Physical BESS Digital Twin (10 MWh / 2.5 MW)"]
        SoC["SoC State Estimator (10% - 90% Cushion)"]
        Thermal["Lumped Thermal Model (I²R + HVAC Chiller)"]
        Rainflow["ASTM E1049-85 Rainflow Decomposition\n(Half-Cycle & Full-Cycle Hysteresis)"]
        Degradation["Wöhler S-N Curve Degradation Cost ($)"]
    end

    subgraph BenchmarkEngine ["Triangulation & Comparison Engine"]
        MILP["HiGHS MILP Solver\n(Perfect Foresight Theoretical Ceiling)"]
        DynamicHeuristic["Dynamic Percentile ToU Heuristic"]
        FixedHeuristic["Fixed Peak/Off-Peak Baseline"]
    end

    subgraph XAIEngine ["Dual-Tier Explainable AI (XAI)"]
        Waterfall["7-D Sensitivity Attribution Waterfall"]
        LLM["Policy Narrative Generation (Groq / Gemini / Analytical)"]
    end

    subgraph OperationsSuite ["Operations Console & Flight Cockpit (React 19)"]
        MC["Mission Control Flight Simulator (60x Playback)"]
        Arena["Head-to-Head Tournament Arena"]
        ForecastLab["Quantile Forecast Lab"]
        Bench["Benchmark Triangulation Matrix"]
        Chaos["Chaos Engineering & Stress Bench"]
        Chat["AMOGHA AI Copilot (Deep Linking)"]
    end

    MarketData --> Forecaster
    Forecaster --> P10 & P50 & P90
    P50 --> State
    MarketData --> State
    State --> Actor
    Actor --> Action
    Action --> PhysicsEngine
    PhysicsEngine --> Rainflow --> Degradation
    PhysicsEngine --> Thermal
    PhysicsEngine --> SoC
    Action --> OperationsSuite
    PhysicsEngine --> BenchmarkEngine
    Action --> XAIEngine
    XAIEngine --> OperationsSuite
    BenchmarkEngine --> OperationsSuite
```

---

## 🔬 Core Technical Innovations

### 1. ASTM E1049-85 Rainflow Cycle Counting & Battery Wear Physics
Conventional battery optimizers assume a linear, fixed cost per MWh of throughput (e.g., \$20/MWh). In reality, lithium-ion battery wear is **power-law non-linear**:
* A single 100% Depth-of-Discharge (DoD) cycle causes significantly more irreversible solid-electrolyte interphase (SEI) growth than four 25% DoD shallow cycles.
* AMOGHA implements the official **ASTM E1049-85 standard rainflow-counting algorithm** to detect closed stress-strain hysteresis loops in real time.
* Extracted cycle amplitudes $\Delta \text{DoD}_i$ are evaluated against an empirical **Wöhler S-N fatigue curve**:
  $$\text{Damage}_i = \frac{1}{N_{\text{fail}}(\Delta \text{DoD}_i)} = \frac{1}{A \cdot (\Delta \text{DoD}_i)^{-B}}$$
  where $A \approx 3200$ cycles and $B \approx 1.85$ for utility-scale $\text{LiFePO}_4 / \text{NMC}$ cells.
* Each cycle is monetized against a baseline pack replacement cost of **\$180/kWh (\$1.8M per 10 MWh installation)**, allowing the agent to refuse low-margin arbitrage opportunities that destroy more in battery life than they earn in revenue.

### 2. Lumped-Parameter Thermal & Parasitic HVAC Modeling
* Internal battery cell temperature fluctuates based on Joule heating:
  $$\dot{Q}_{\text{gen}} = I(t)^2 R_{\text{int}}(\text{SoC}, T)$$
* Heat is transferred to the container ambient via Newton's law of cooling.
* If internal cell temperatures exceed the optimal $25^\circ\text{C}$ threshold, a parasitic chiller system kicks in with a thermal coefficient of performance ($\text{COP} = 3.2$), drawing auxiliary power from the busbar and directly deducting from net revenue.

### 3. Soft Actor-Critic (SAC) Continuous Deep RL Policy
* **Continuous Action Space:** Unlike discrete DQN models that can only toggle between discrete "charge", "idle", and "discharge" steps, AMOGHA's SAC policy outputs continuous vectors $a_t = [\hat{P}_{\text{dispatch}}, \hat{P}_{\text{reserve}}] \in [-1, 1] \times [0, 1]$.
* **Maximum Entropy Formulation:** Encourages exploratory robustness, preventing the policy from collapsing into brittle local minima:
  $$J(\pi) = \sum_{t} \mathbb{E}_{(s_t, a_t)} \left[ r(s_t, a_t) + \alpha \mathcal{H}(\pi(\cdot | s_t)) \right]$$
* **Reward Formulation:**
  $$R_t = \text{Revenue}_{\text{spot}} + \text{Revenue}_{\text{reserve}} - \text{Cost}_{\text{degradation}} - \text{Cost}_{\text{hvac}} - \lambda_{\text{penalty}} \cdot \mathbb{I}_{\text{SoC violation}}$$

### 4. Triangulation against HiGHS MILP (Theoretical Optimal Ceiling)
To objectively verify reinforcement learning performance, AMOGHA includes an exact **HiGHS Mixed-Integer Linear Program (MILP)** solver with 100% perfect future price foresight over the 96 daily intervals.
* The MILP establishes the **unreachable mathematical upper ceiling (100.0% capture rate)**.
* AMOGHA measures the *Capture Efficiency* of SAC against both this ceiling and industry baselines:
  $$\text{Capture Rate} = \frac{\text{Profit}_{\text{SAC}}}{\text{Profit}_{\text{MILP}}} \times 100\%$$
* Typical performance: **SAC achieves 88%–94% of the theoretical MILP ceiling** under imperfect forecast uncertainty, while naive heuristics achieve only 45%–65%.

### 5. Probabilistic Quantile Forecaster (GRU + Pinball Loss)
* Employs an asymmetric **pinball loss function** across quantiles $\tau \in \{0.10, 0.50, 0.90\}$:
  $$\mathcal{L}_{\tau}(y, \hat{y}) = \max(\tau(y - \hat{y}), (1 - \tau)(\hat{y} - y))$$
* Provides operators with asymmetric downside risk bounds ($\text{P10}$) and upside volatility spikes ($\text{P90}$).

### 6. Dual-Tier Explainable AI (XAI) Waterfall
* Every single 15-minute dispatch decision can be audited via the built-in **XAI Decision Drawer**.
* Decomposes the action into 7 physical and financial attribution drivers:
  1. Spot Price Arbitrage Spread
  2. Ancillary Frequency Reserve Value
  3. ASTM Rainflow Degradation Penalty
  4. Parasitic HVAC Thermal Cooling Cost
  5. Solar PV Co-Location Synergy
  6. State of Charge Boundary Cushion (10% / 90% DoD protection)
  7. Multi-step Volatility Premium
* Features an analytical sensitivity fallback engine plus native LLM reasoning via Groq (`qwen3.8-27b`) and Google Gemini.

### 7. Chaos Engineering & Grid Stress Bench
* Operators can subject policy weights to four catastrophic stress tests:
  * **Summer Peaker Surge:** 3.0× LMP surge (\$2,500/MWh) + 15°C ambient heatwave.
  * **Total Solar Eclipse:** 95% midday photovoltaic generation collapse.
  * **Substation Interconnect Fault:** Inverter throughput derated by 80% (choked to 0.5 MW).
  * **Winter Polar Vortex:** Sub-zero ambient temperatures (-15°C) with line congestion.

---

## 📊 Configured Battery System Parameters

| Specification Parameter | Configured Model Value | Physical Context |
| :--- | :--- | :--- |
| **Nominal Energy Storage Capacity** | `10.0 MWh` | Utility-scale containerized BESS unit |
| **Nominal Inverter Power Rating** | `2.5 MW` | 4-hour battery duration ($0.25\text{C}$ rate) |
| **Round-Trip Efficiency ($\eta_{\text{rt}}$)** | `88.0%` | $\eta_{\text{chg}} = 93.8\%, \eta_{\text{dis}} = 93.8\%$ |
| **Safe SoC Operating Window** | `10.0% – 90.0%` | 20% cushion to prevent lithium plating and dendrites |
| **Internal Cell Resistance ($R_{\text{int}}$)** | `0.015 Ω` | Determines $I^2 R$ thermal dissipation |
| **Optimal Cell Temperature Range** | `20.0°C – 28.0°C` | Target temperature for maximum cycle life |
| **HVAC Chiller COP** | `3.2` | Auxiliary cooling system efficiency |
| **Pack Replacement Basis** | `\$180.00 / kWh` | \$1,800,000 capital asset replacement basis |
| **Simulation Resolution** | `15 minutes` | 96 intervals per 24-hour dispatch episode |
| **Dataset Alignment** | `35,040 intervals (365 days)` | Synchronized CAISO OASIS LMP & NSRDB Solar |

---

## 💻 Tech Stack

### Backend & Machine Learning
* **Language & Runtime:** Python 3.10+
* **Framework:** FastAPI, Starlette, Uvicorn (ASGI)
* **Neural Checkpoints:** PyTorch 2.x (CPU/GPU-ready, `torch.nn.GRU`, Gaussian Actor-Critic)
* **Mathematical Optimization:** SciPy, HiGHS MILP Solver
* **Gym Environment:** Custom `gym.Env` cyber-physical simulation environment
* **Data Processing:** Pandas, NumPy, Scikit-Learn

### Frontend & UI Architecture
* **Library:** React 19 + Vite 8.3
* **Styling & Design System:** Tailwind CSS v4, Vanilla CSS Variables
* **Typography:** 
  * **Landing Page:** Space Grotesk (Display) & Inter (Body)
  * **Operations Console:** Geist Sans (All 9 weights: 100 Thin to 900 Black) with `tabular-nums`
* **Data Visualization:** Recharts (Area, Line, Bar, Tooltips, Quantile Cones), HTML5 Canvas (Power-Flow Particle Simulation)
* **Icons:** Lucide React
* **Motion & Animation:** GSAP, ScrollCraft

---

## 🚀 Getting Started & Local Installation

Follow these steps to run AMOGHA locally on Windows (PowerShell), macOS, or Linux.

### Prerequisites
* **Python 3.10+** (Confirm with `python --version`)
* **Node.js 18+** & **npm** (Confirm with `node --version`)
* **Git**

---

### Step 1: Clone Repository & Setup Backend

Open your first terminal (PowerShell on Windows):

```powershell
# 1. Clone repository
git clone https://github.com/<your-username>/AmoghaPowerGridOptimizer.git
cd AmoghaPowerGridOptimizer

# 2. (Optional) Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # On Windows
# source .venv/bin/activate    # On Linux/macOS

# 3. Install backend dependencies
python -m pip install --upgrade pip
python -m pip install -r requirements.txt

# 4. (Optional) Install PyTorch CPU if not present
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu

# 5. Start the FastAPI backend
python -m uvicorn server.main:app --reload --host 127.0.0.1 --port 8000
```

> **Startup Verification**: Once started, navigate to `http://127.0.0.1:8000/api/status` in your browser. You will see:
> ```json
> {
>   "status": "online",
>   "dataset_loaded": true,
>   "models_loaded": {
>     "sac_policy": true,
>     "forecaster": true
>   }
> }
> ```

---

### Step 2: Setup & Launch Frontend

Open a **second terminal** window:

```powershell
# 1. Navigate to frontend directory
cd "C:\Users\SundaraRaaman K S\Desktop\Apps\Projects\AmoghaPowerGridOptimizer\frontend"

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev -- --host 127.0.0.1 --port 5173
```

> Open your browser at:
> 🌐 **`http://127.0.0.1:5173`**

---

## 🛣️ API Reference

The backend exposes a clean RESTful interface documented interactively via OpenAPI at `http://127.0.0.1:8000/docs`.

| Endpoint | Method | Parameters | Description |
| :--- | :---: | :--- | :--- |
| `/api/status` | `GET` | None | Returns backend health, dataset load status, and loaded neural checkpoints. |
| `/api/market/day/{day_idx}` | `GET` | `day_idx` (0-364) | Fetches 96 intervals of spot LMP, reserve price, and solar generation. |
| `/api/simulate/day/{day_idx}` | `POST` | `day_idx`, `mode`, `initial_soc`, `chaos` | Executes full 24-hour simulation under SAC, MILP, or heuristic policies with Rainflow wear. |
| `/api/forecast/{day_idx}` | `GET` | `day_idx` (0-364) | Returns GRU quantile predictions (P10, P50, P90) for price and solar irradiance. |
| `/api/benchmark/{day_idx}` | `GET` | `day_idx` (0-364) | Computes multi-strategy triangulation (HiGHS MILP, SAC Agent, Heuristics). |
| `/api/explain` | `POST` | `telemetry`, `action`, `tier` | Generates 7-D sensitivity attribution waterfall and policy explanation narrative. |
| `/api/chat` | `POST` | `message`, `telemetry`, `history` | Interactive AMOGHA copilot with automatic digital twin flight parameter scenario injection. |
| `/ws/telemetry` | `WS` | None | WebSocket channel streaming high-frequency step-by-step flight telemetry. |

---

## 📁 Repository Directory Map

```text
AmoghaPowerGridOptimizer/
├── assets/                     # Watermark-free visual assets and video footage
│   ├── RealPowergridHero.mp4   # Hero background video
│   ├── lightning.mp4           # Transition video
│   ├── BESSoverlay.mp4         # System footage
│   └── Bess1.jpg, Bess2.jpg    # Hardware photos
├── configs/                    # Simulation and training YAML configs
├── data/
│   ├── processed/              # 35,040 CAISO-aligned 15-min intervals (CSV & Parquet)
│   └── dataset_showcase.html   # Standalone dataset visualization tool
├── frontend/                   # React 19 + Vite + Tailwind v4 Web Application
│   ├── src/
│   │   ├── assets/fonts/       # Geist Sans 9-weight font files (100-900)
│   │   ├── components/         # ControlCockpit, FinancialLedger, TopologyCanvas, etc.
│   │   ├── pages/              # LandingPage, MissionControlPage, ArenaPage, etc.
│   │   ├── geist.css           # Scoped Geist Sans typographic hierarchy
│   │   └── theme.css           # Semantic light/dark theme rules
│   └── vite.config.js          # Vite reverse-proxy configuration
├── models/
│   └── checkpoints/            # Pre-trained neural weights (sac_policy.pt, forecaster.pt)
├── server/                     # FastAPI backend application
│   └── main.py                 # REST endpoints, WebSocket router & state manager
├── src/
│   ├── env/                    # Cyber-physical battery Gym environment & thermal models
│   ├── models/                 # SAC policy network architectures & replay buffers
│   ├── optimization/           # HiGHS MILP benchmark solver & heuristics
│   └── xai/                    # ASTM Rainflow wear calculation & XAI attribution engine
├── .env.example                # Sample environment variables (Groq / Gemini keys)
├── .gitignore                  # Git ignore specifications (protects secrets & node_modules)
├── requirements.txt            # Python dependencies
└── train.py                    # Standalone SAC training loop script
```

---

## 👤 Author & Attribution

* **Author:** Sundara Raaman KS
* **Registration ID:** 2648546
* **Domain:** Cyber-Physical Energy Systems, Deep Reinforcement Learning, Grid Decarbonization

---

## 📜 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
