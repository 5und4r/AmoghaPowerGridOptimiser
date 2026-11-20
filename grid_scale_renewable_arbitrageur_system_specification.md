# Name of the project.
# AMOGHA
## EFFICIENTLY PRECISE

TITLE FOR CONTEXT: GRID-SCALE RENEWABLE ARBITRAGEUR
## Autonomous AI-Powered BESS Market Optimization & Industrial Digital Twin

* **Project Developer:** SUNDARA RAAMAN KS
* **Register Number:** 2648546
* **Domain:** Quantitative Energy Systems, Deep Reinforcement Learning, Probabilistic Time-Series, Cyber-Physical Digital Twins

---

## 1. Executive Summary & Core Purpose

### 1.1 The Layman's Analogy
Think of this system as an **autonomous Wall Street trading desk, but instead of buying and selling stocks, it buys and sells massive volumes of wholesale electricity using a utility-scale rechargeable battery (BESS)**.

### 1.2 The Core Problem
Electricity prices swing wildly throughout the day based on instantaneous supply and demand:
* **Midday (Excess Solar / Low Prices):** Millions of solar panels push cheap power into the transmission grid. Without storage, clean generation is curtailed (shut down), and spot market prices collapse (often dipping into negative territory).
* **Evening (Sunset Peak / High Prices):** As solar power vanishes and commercial/residential air conditioning and lighting switch on, grid operators fire up expensive, high-emission peaker plants, driving prices up dramatically (e.g., from $\$30/\text{MWh}$ to over $\$2,000/\text{MWh}$).

### 1.3 Why Static Rules Fail & Why AI is Required
A simplistic heuristic rule (e.g., *"charge at 1:00 PM, sell at 7:00 PM"*) fails in real-world deployment for three primary reasons:
1. **Weather Volatility:** Sudden cloud fronts drop local solar irradiance unexpectedly, triggering unseasonal midday price spikes.
2. **Hardware Degradation & Cell Chemistry:** Industrial batteries cost millions of dollars and have a finite cycle life. Discharging aggressively for marginal gains accelerates chemical wear. If an action makes $\$150$ in market revenue but causes $\$200$ worth of cell degradation, the asset loses net value.
3. **Severe Market Tail-Events:** Extreme heatwaves or line trips generate short 30-to-45-minute price spikes. If the battery was prematurely drained by a static rule, it misses the highest-margin arbitrage windows.

The project builds an autonomous agent that maximizes net economic profit while mathematically protecting the battery's physical lifespan.

---

## 2. System Architecture & Artificial Neural Network (ANN) Integration

The architecture separates predictive foresight from policy execution. Artificial Neural Networks are deployed across two core layers:

```
                  [ 1. INPUT DATA STREAMS ]
               CAISO LMP Spot Prices + NREL Solar
                               │
                               ▼
        [ 2. FORECASTING & PREDICTION ENGINE (ANN #1) ]
         PatchTST / Temporal Fusion Transformer (TFT)
        Outputs: 24h Probabilistic Quantiles (P10, P50, P90)
                               │
                               ▼
            [ 3. STRATEGIC DECISION BRAIN (ANN #2) ]
              RL Policy: Soft Actor-Critic (SAC) / PPO
             State: SoC + Current Price/Solar + Forecasts
                               │
                Action: Dispatch a_t in [-1.0, 1.0]
                               │
                               ▼
             [ 4. DIGITAL TWIN SIMULATION RUNNER ]
                 Farama Gymnasium Battery Env
             (Tracks SoC, Thermal Losses, DoD Degradation)
                               │
                               ▼
               [ 5. MARKET REVENUE & REWARD LOGIC ]
          Reward = Dispatched Cash Flow - Cell Wear Penalty
                               │
                               ▼
               [ 6. APPLICATION & AUDIT INTERFACE ]
        Interactive Digital Twin Canvas + XAI Audit Inspector
```

### 2.1 ANN Component 1: The Probabilistic Forecaster
* **Role:** Multi-horizon time-series prediction.
* **Architecture:** Patch Time-Series Transformer (PatchTST) or Temporal Fusion Transformer (TFT).
* **Functionality:** Ingests historical pricing, ambient temperatures, and solar irradiance. Instead of predicting a single point estimate, it outputs **quantile distributions** ($P_{10}, P_{50}, P_{90}$) across a rolling 24-hour horizon at 15-minute intervals. This informs the downstream decision-maker of market uncertainty and risk.

### 2.2 ANN Component 2: The Decision Brain (Actor-Critic Policy Network)
* **Role:** Autonomous continuous power dispatch optimization.
* **Architecture:** Deep Reinforcement Learning using Soft Actor-Critic (SAC) or Proximal Policy Optimization (PPO) implemented via Multi-Layer Perceptrons (MLP) with layer normalization.
* **Functionality:** Ingests the current system state (battery State of Charge, real-time market price, local solar generation, time embeddings) concatenated with the 24-hour forecast distribution from ANN #1. It outputs a continuous dispatch control action $a_t \in [-1.0, 1.0]$.

---

## 3. Mathematical Foundations & Physical Modeling

### 3.1 State Space $S_t$
At each 15-minute time-step $t$ ($\Delta t = 0.25\text{ hours}$), the observation vector fed into ANN #2 is:
$$S_t = \Big[ \text{SoC}_t, P_t, G_t, \sin\left(\frac{2\pi h}{24}\right), \cos\left(\frac{2\pi h}{24}\right), \hat{\mathbf{P}}_{t+1:t+H}, \hat{\mathbf{G}}_{t+1:t+H} \Big]$$
Where:
* $\text{SoC}_t \in [0.0, 1.0]$: State of Charge of the battery.
* $P_t$: Current wholesale electricity spot price ($\$/\text{MWh}$).
* $G_t$: Current active solar generation ($\text{MW}$).
* $\hat{\mathbf{P}}, \hat{\mathbf{G}}$: Forecast vectors for prices and solar over horizon $H$.

### 3.2 Action Space $A_t$
Continuous action $a_t \in [-1.0, 1.0]$ where:
* $a_t > 0$: Discharge energy into the grid (Sell).
* $a_t < 0$: Charge energy into the battery from solar or grid (Buy).
* $a_t = 0$: Idle (Conserve battery life).
* Target Power: $P_{\text{target}} = a_t \cdot P_{\text{max\_power}}$.

### 3.3 Battery Dynamics & Efficiency Losses
Energy storage is not lossless. An AC-to-AC round-trip efficiency ($\eta_{\text{rt}} \approx 88\%$) implies an internal one-way efficiency:
$$\eta = \sqrt{\eta_{\text{rt}}} \approx \sqrt{0.88} \approx 0.938$$

* **Discharging:** Energy extracted internally exceeds energy delivered to the grid:
  $$\text{SoC}_{t+1} = \text{SoC}_t - \frac{P_{\text{discharge}} \cdot \Delta t}{\eta \cdot C_{\text{battery}}}$$
* **Charging:** Only a fraction of drawn energy enters storage:
  $$\text{SoC}_{t+1} = \text{SoC}_t + \frac{P_{\text{charge}} \cdot \eta \cdot \Delta t}{C_{\text{battery}}}$$

### 3.4 Non-Linear Degradation Cost Model
Lithium-ion cell wear accelerates exponentially at extreme Depths of Discharge (DoD). The degradation penalty per megawatt-hour throughput is amortized against battery replacement capital expenditure (CapEx):
$$C_{\text{throughput}} = \frac{\text{Replacement Cost} \times C_{\text{battery}}}{2 \times \text{Cycle Life}_{80\%\text{DoD}} \times C_{\text{battery}} \times 0.80}$$
$$C_{\text{wear}}(t) = |P_{\text{actual}}| \cdot \Delta t \cdot C_{\text{throughput}}$$

### 3.5 Step Reward Function
The net reward $R_t$ penalizes hardware degradation and bounds violations:
$$R_t = \underbrace{\Big( P_{\text{actual}} \cdot P_t \cdot \Delta t \Big)}_{\text{Market Cash Flow}} - \underbrace{C_{\text{wear}}(t)}_{\text{Degradation Penalty}} - \underbrace{\lambda \cdot \Big( \max(0, \text{SoC}_t - 0.95)^2 + \max(0, 0.05 - \text{SoC}_t)^2 \Big)}_{\text{Boundary Violation Penalty}}$$

---

## 4. Data Strategy & External API Integrations

You only need **one** regional grid market. CAISO is the premier choice due to its high solar penetration and stark "Duck Curve" dynamics.

### 4.1 Datasets
1. **Grid Pricing (CAISO OASIS):**
   * **Source:** California Independent System Operator open portal.
   * **Resolution:** 5-minute and 15-minute Locational Marginal Pricing (LMP).
   * **Authentication:** **No API key required**. Public REST endpoint or direct download via the Python `gridstatus` library.
2. **Solar Irradiance & Weather (NREL NSRDB):**
   * **Source:** National Renewable Energy Laboratory (NSRDB PSM3).
   * **Data Points:** Global Horizontal Irradiance (GHI), Direct Normal Irradiance (DNI), and ambient temperature matching the chosen CAISO node coordinates.
   * **Authentication:** **Free API Key** obtained immediately from `developer.nrel.gov/signup`.

### 4.2 Data Ingestion & Offline Preprocessing
Rather than pinging external APIs on every app refresh, an ingestion script processes 1 full year of historical records into a fast local storage format:
* Clean timestamp alignments to uniform 15-minute bins ($\Delta t = 0.25\text{h}$).
* Handle null values via forward filling.
* Export to a single high-performance file: `caiso_solar_aligned.parquet`.

### 4.3 Explainable AI (XAI) API
To provide natural-language reasoning for trade decisions:
* **Primary:** Google AI Studio (Gemini 2.5 Flash API) — free tier, generous rate limits.
* **Alternative:** Groq Cloud (Llama 3.3 70B API) — ultra-low latency token generation.
* **Mechanism:** The backend sends a compact telemetry JSON payload (price, SoC, degradation, action) at any given step to the model. The model returns a 2-sentence rationale detailing the economic and electrochemical trade-off.

---

## 5. UI/UX Paradigm: Digital Twin Flight Simulator

To avoid generic dashboard designs, the user experience is built as a **Single-Canvas Mission Control Center**:

### 5.1 Interactive Power-Flow Topology Canvas
A real-time topological visualization of the system nodes:
* **Solar Farm:** Radiates gold particles when generating power.
* **Battery Storage (10 MWh BESS):** Displays cross-sectional fill levels, internal cell temperatures, and charging glow.
* **Grid Substation:** Displays incoming/outgoing transmission flows with high-contrast emerald energy pulses indicating profitable discharge events.
* **Dynamic Interconnect Bus:** Animated particle velocities scale with active megawatt power flow.

### 5.2 Market Flight Scrubber
A timeline control bar located at the bottom of the interface:
* Play, Pause, and dynamic speed multipliers ($1\times, 5\times, 20\times, 60\times$).
* Real-time scrub bar to jump to any 15-minute interval in the year.
* Instant KPI ticker updates for cumulative profit, battery State of Health (SoH), and current market price.

### 5.3 Human vs. Machine Arbitrage Arena
A gamified benchmark module:
* Allows the user to manually control power dispatch using continuous sliders (`[-Charge | Hold | Discharge+]`) across a 24-hour cycle.
* Runs side-by-side against the RL Actor-Critic policy.
* Final scoreboard compares **Gross Revenue**, **Battery Wear Incurred**, and **Net Profit**.

### 5.4 Chaos Engineering & Grid Stress Injector
Tactile trigger buttons to test policy resilience under edge cases:
* **Heatwave Demand Spike:** Forces prices to $\$2,500/\text{MWh}$ for 45 minutes.
* **Overcast Cloud Wall:** Drops solar irradiance by $85\%$ instantaneously.
* **Interconnect Choke:** Restricts maximum dispatch throughput to $20\%$.

### 5.5 Explainable AI (XAI) Audit Drawer
An expandable side panel that updates on user inspection:
* Explains the agent's exact decision logic for any step.
* Displays the price quantile forecast distribution graph.
* Itemizes the financial ledger (gross cash flow vs. battery depreciation cost).

### 5.6 3D Hero Landing Experience
* Built using **Spline** (`spline.design`) or **React Three Fiber**.
* Houses an interactive, low-poly 3D industrial battery container with ambient glow shaders that responds to cursor movements.
* Overlaid with an aerospace-grade HUD aesthetic (deep carbon surfaces, hairline borders, and monospaced telemetry fonts).

---

## 6. System Directory Structure

```text
battery-arbitrage-ai/
├── configs/
│   ├── battery_config.yaml         # Physical hardware parameters
│   └── agent_config.yaml           # RL training hyperparameters
├── data/
│   ├── raw/                        # Ingested CAISO & NREL historical files
│   └── processed/                  # caiso_solar_aligned.parquet
├── src/
│   ├── data/
│   │   ├── ingestion.py            # API extractors for CAISO & NREL
│   │   └── preprocessor.py         # Timestamp alignment & feature engineering
│   ├── environment/
│   │   ├── battery.py              # Physics & degradation digital twin
│   │   └── battery_env.py          # Farama Gymnasium custom environment
│   ├── models/
│   │   ├── forecaster.py           # PatchTST / TFT PyTorch model
│   │   └── rl_policy.py            # SAC Actor-Critic inference wrapper
│   ├── benchmarks/
│   │   ├── rule_based.py           # Heuristic benchmark (Fixed charge/sell window)
│   │   └── milp_optimal.py         # Pyomo + HiGHS perfect-foresight ceiling
│   └── xai/
│       └── explainability.py       # Gemini / Groq prompt generation engine
├── server/
│   └── main.py                     # FastAPI WebSocket & REST endpoints
├── frontend/                       # React + Vite application
│   ├── src/
│   │   ├── components/
│   │   │   ├── TopologyCanvas.jsx  # Interactive HTML5 Canvas power-flow
│   │   │   ├── ControlCockpit.jsx  # Playhead scrubber & speed toggles
│   │   │   ├── ArenaMode.jsx       # Human vs. Machine challenge
│   │   │   ├── ChaosPanel.jsx      # Grid emergency injection triggers
│   │   │   └── XAIDrawer.jsx       # Decision audit inspector
│   │   └── App.jsx                 # Main application view
│   ├── package.json
│   └── tailwind.config.js
├── train.py                        # RL training execution script
├── requirements.txt
└── README.md
```

---

## 7. End-to-End Implementation Roadmap

### Phase 1: Data Acquisition & Preprocessing
1. Install `gridstatus` and download 12 months of CAISO Day-Ahead & Real-Time LMP data.
2. Query NREL NSRDB for matching solar coordinates using your free API key.
3. Align both feeds to uniform 15-minute intervals, compute calendar features ($\sin / \cos$ hour encodings), and save to `data/processed/caiso_solar_aligned.parquet`.

### Phase 2: Cyber-Physical Battery Digital Twin
1. Build `Battery` class modeling capacity ($10\text{ MWh}$), inverter limits ($2.5\text{ MW}$), internal resistance, and round-trip efficiency ($\eta_{\text{rt}} = 0.88$).
2. Integrate a DoD-based degradation cost function to calculate dollar wear per step.
3. Build the custom `BatteryArbitrageEnv(gym.Env)` environment implementing `reset()`, `step()`, and observation vector assembly.

### Phase 3: Mathematical Benchmarking & Forecasting ANN
1. Construct a Mixed-Integer Linear Program (MILP) in `Pyomo` using the `HiGHS` solver. Solve the arbitrage schedule across the test split assuming 100% future price visibility to establish the absolute revenue ceiling.
2. Implement a baseline heuristic rule ("charge 11 AM - 3 PM, discharge 6 PM - 9 PM").
3. Train the probabilistic time-series forecasting model (PatchTST or TFT) to predict rolling 24-hour prices and solar generation.

### Phase 4: Reinforcement Learning Policy Training
1. Train a Soft Actor-Critic (SAC) agent on the Gymnasium environment using `stable-baselines3`.
2. Tune reward scaling to ensure the agent strikes an optimal balance between market revenue and battery degradation.
3. Validate policy performance against the MILP ceiling and heuristic baseline across test episodes.
4. Export the trained actor model to `.onnx` for low-latency production inference.

### Phase 5: Backend Streaming API & XAI Engine
1. Set up a `FastAPI` service with WebSocket support to stream environment step frames (SoC, power, price, revenue) at high speeds.
2. Build the `explainability.py` module connecting to Google AI Studio (Gemini 2.5 Flash) or Groq (Llama 3.3 70B) to generate real-time dispatch audit logs on demand.

### Phase 6: Frontend Development & Topology Canvas
1. Scaffold the frontend with React, Vite, and Tailwind CSS.
2. Implement the **Topological Canvas** using HTML5 Canvas or Three.js to render animated particle flows between the Solar, Battery, and Substation nodes.
3. Build the **Playback Scrubber**, **Human vs. Machine Arena**, and **Chaos Injection Panel**.
4. Integrate the 3D container hero element via Spline to finalize the aerospace/industrial aesthetic.


Upgrade	What It Adds to the Simulation	Why Evaluators Love It
1. Revenue Stacking (Arbitrage + Frequency Reserve)	Instead of just choosing Charge / Discharge, the AI also chooses how much battery capacity to allocate to Grid Frequency Regulation for steady standby income.	Shows you understand real power-market economics, not just "buy low, sell high."
2. Ambient Temperature & Cooling Load	We already get ambient temperature from the NREL weather dataset. We use it to calculate HVAC cooling energy loss and adjust battery degradation on hot days.	Connects the weather dataset directly to battery physics, making the Digital Twin genuinely realistic.



In this system, Artificial Neural Networks (ANNs) are only the function approximators—the pattern-recognition engines. Around them sits a stack of operations research, control theory, signal processing, and game-theoretic algorithms that handle physical battery wear, market benchmarking, and risk calculation.1. Deep Reinforcement Learning Control AlgorithmsWhile the policy and value networks are built using neural networks, the learning and decision-making rules governing them are distinct control algorithms:Soft Actor-Critic (SAC): An off-policy, maximum-entropy RL algorithm designed for continuous action spaces ($a_t \in [-1, +1]$). Unlike standard algorithms that only maximize cumulative reward, SAC maximizes a joint objective of expected profit + policy entropy ($\mathcal{H}(\pi)$). This forces the agent to explore diverse charging strategies and prevents it from collapsing early into a rigid, brittle schedule.Clipped Double Q-Learning (Twin Critics): Embedded inside SAC to solve overestimation bias. Two independent critic networks estimate the long-term value of an action, and the algorithm takes the minimum of the two ($\min(Q_1, Q_2)$) so the agent does not make overly optimistic bets on volatile electricity price spikes.Prioritized Experience Replay (PER): A sampling algorithm for the replay buffer that replays rare, high-impact market events (like sudden $2,000/MWh price surges or negative midday pricing) more frequently than routine, flat-price hours.2. Operations Research & Exact Optimization (No ML)To prove your AI is actually smart, you need to know the theoretical maximum profit possible on any given day. For that, you use classical mathematical optimization—zero neural networks involved:Mixed-Integer Linear Programming (MILP): Formulated in Pyomo and solved using the HiGHS open-source solver. Given historical prices with 100% hindsight, MILP treats every 15-minute charge/discharge decision as a constrained linear variable and solves for the mathematically guaranteed global optimum.Simplex & Interior-Point Algorithms: The underlying linear programming algorithms inside HiGHS that traverse the feasible polytope of battery capacity and inverter power limits to find the exact profit ceiling.Branch-and-Bound: A combinatorial tree-search algorithm used by the MILP solver whenever binary constraints are introduced (such as enforcing that the battery cannot simultaneously charge and discharge within the same time step).3. Electrochemical Fatigue & Physics AlgorithmsSimulating a real Battery Energy Storage System (BESS) requires domain-specific engineering algorithms inside your Gymnasium environment:Rainflow Cycle-Counting Algorithm: Originally developed in mechanical engineering for metal fatigue, this signal-processing algorithm scans irregular State-of-Charge ($\text{SoC}$) time-series curves, detects local peaks and valleys, and decomposes erratic charging behavior into discrete half-cycles and full-cycles at specific Depths of Discharge ($\text{DoD}$). This allows you to compute non-linear lithium-ion degradation costs accurately rather than assuming flat wear per megawatt-hour.Discrete-Time State-Space Integration: A numerical step-integration model tracking energy conservation across intervals ($\Delta t = 0.25\text{ hr}$), applying asymmetric one-way inverter efficiencies ($\sqrt{\eta_{\text{RT}}}$) and parasitic HVAC cooling loads driven by ambient temperature.4. Statistical Forecasting & Feature Engineering AlgorithmsBefore the RL agent sees any data, statistical and signal-processing algorithms structure the uncertainty:Quantile Regression (Pinball Loss Optimization): Instead of standard Mean Squared Error (MSE)—which only predicts a single average price—the forecasting model (PatchTST or Temporal Fusion Transformer) is trained using the Pinball Loss function:$$\mathcal{L}_q(y, \hat{y}) = \max\big(q(y - \hat{y}),\; (q - 1)(y - \hat{y})\big)$$By optimizing for quantiles $q \in \{0.10, 0.50, 0.90\}$, the algorithm outputs explicit downside and upside risk bounds ($P_{10}, P_{50}, P_{90}$) so the controller knows when price forecasts are highly uncertain.Cyclical Trigonometric Encoding: Maps linear timestamps (hour of day, day of year) onto a continuous 2D unit circle using $\sin\left(\frac{2\pi t}{T}\right)$ and $\cos\left(\frac{2\pi t}{T}\right)$ transformations so the models understand that 23:45 and 00:00 are 15 minutes apart rather than 23.75 hours apart.5. Heuristic Baselines & Game-Theoretic ExplainabilityTime-of-Use (ToU) Threshold Heuristics: Deterministic if/else rule algorithms (e.g., charge when price drops below the rolling 24-hour 25th percentile; discharge above the 75th percentile) used as your baseline floor to demonstrate how much extra value the RL agent captures.SHAP (SHapley Additive exPlanations): A cooperative game-theory algorithm used in the Explainable AI (XAI) inspector alongside the LLM. SHAP computes the exact marginal contribution of each input feature (current $\text{SoC}$, forecasted evening price spike, battery cell temperature) to the RL agent's chosen power dispatch, giving you mathematical proof of why the agent acted before the LLM translates those numbers into plain English.


[ Phase 1: Digital Twin Physics with Parasitic HVAC & Rainflow Algorithm ]  <-- (Current step)
                                    │
                                    ▼
[ Phase 2: Dual Market Pipeline (CAISO LMP + Ancillary Services + NREL Weather) ]
                                    │
                                    ▼
[ Phase 3: Benchmark Suite (ToU Percentile Heuristic + Dual-Market HiGHS MILP) ]
                                    │
                                    ▼
[ Phase 4: Probabilistic Pinball Forecaster + Continuous SAC Agent (PER + Twin Critics) ]
                                    │
                                    ▼
[ Phase 5: FastAPI Streaming Engine + Dual-Tier XAI (SHAP + Gemini API) ]
                                    │
                                    ▼
[ Phase 6: Mission Control Frontend (Topology Canvas + Reserve Headroom + SHAP Waterfall) ]