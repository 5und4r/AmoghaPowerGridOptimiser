# AMOGHA front-end context

This note records verified project context for future UI development. The authoritative specification is `grid_scale_renewable_arbitrageur_system_specification.md`; backend truth is in `server/main.py`, `src/`, and `configs/`.

## Product in one paragraph

AMOGHA (“Efficiently Precise”) is a research/engineering prototype for grid-scale battery-energy-storage dispatch and renewable-market arbitrage. Its digital twin models a utility-scale LFP battery, trains/invokes forecasting and reinforcement-learning components, compares dispatch strategies, and exposes simulation telemetry and decision explanations through a React console and FastAPI service. It is an operations/research interface, not a confirmed production dispatch platform.

## Verified hardware and model context

- Battery: 10.0 MWh nameplate, 2.5 MW maximum power (0.25C), lithium iron phosphate chemistry.
- AC-to-AC round-trip efficiency: 88%; one-way efficiency is derived from the square root.
- Battery SoC boundaries: 5% to 95%; the episode normally starts at 50%.
- Simulation interval: 15 minutes; 96 intervals per 24-hour episode.
- Wear and thermal costs are included in the digital twin; do not present gross revenue as net value or imply the model can avoid degradation.
- Policy: SAC inference wrapper in the implementation; forecaster produces price/solar quantiles. Model checkpoints are optional at startup, so model-loaded status can be false.
- Benchmarks: fixed/dynamic heuristic baselines and a Pyomo/HiGHS MILP perfect-foresight ceiling. The MILP is an upper-bound comparison, not a realistic deployable competitor or guaranteed outcome.
- Explainability: analytical/attribution logic with optional external LLM reasoning tiers. Provider availability and credentials are runtime-dependent; never promise every LLM tier is available.

## Data truth and status handling

CAISO/NREL connectors exist in ingestion modules, but the default local application obtains/creates a CAISO-aligned synthetic 2023 dataset. The frontend must not claim a current live market feed or actual present-day CAISO prices. Label simulated content and selected dataset dates clearly. `GET /api/status` is the authoritative source for service/dataset/model/hardware readiness. Do not use the hardcoded initial chat telemetry in `App.jsx` as real telemetry; display an empty/loading state until a real update arrives.

## Frontend architecture

- React + Vite + React Router, React 19. Vite dev server proxies the local FastAPI app; charting uses Recharts.
- Existing route map: `/` landing; `/mission-control` digital-twin playback and telemetry; `/arena` manual-vs-policy comparison; `/forecast` probabilistic forecast; `/benchmarks` strategy comparison; `/chaos` stress testing. Unknown paths redirect to `/`.
- Existing visual/interaction components include `TopologyCanvas` (power-flow canvas), `Battery3DHero`, `ControlCockpit` (play/speed/scrubber), `FinancialLedger`, `XAIDrawer`, `ChaosPanel`, and `AMOGHAChat`.
- Mission Control receives telemetry updates for shared chat context. The chat is globally mounted and should remain available, but can be visually quieter/collapsible on the marketing route.
- Subtle developer information belongs in a small, accessible footer easter egg. Do not expose secrets or environment variable contents.

## Backend interface — preserve exactly

`frontend/src/lib/api.js` is the client contract. Maintain request fields and paths:

- `GET /api/status` — service and hardware/model/data readiness.
- `GET /api/market/day/{day_idx}` — 96 intervals for a day.
- `GET /api/forecast/{day_idx}` — forecast/uncertainty data.
- `POST /api/simulate/day/{day_idx}` — simulation with `mode`, `initial_soc`, optional `actions`, and `chaos` (`price_multiplier`, `solar_multiplier`, `inverter_derate_mw`, `temp_offset_c`).
- `POST /api/step` — single interval with `step_idx`, `action`, `current_soc`, `current_temp`, `day_idx`, and optional `chaos`.
- `GET /api/benchmark/{day_idx}` — baseline/MILP comparison.
- `POST /api/explain` — `telemetry`, `action`, and optional `force_tier`.
- `WS /ws/telemetry` — bidirectional telemetry stream and client commands; close connections when leaving a streaming page.

The `API_BASE` and `WS_BASE` in `api.js` use relative/proxied endpoints at Vite port 5173 and local FastAPI at 8000 otherwise. Do not silently change this behavior while restyling.

## User-approved visual requirements

- Landing loader text exactly: **“Loading the Batteries”**.
- Hero uses the real `powergridHero.mp4`, with “Welcome to the era of efficient electricity” in the foreground on the left and video weighted behind it at the far right.
- Grid-challenge section uses `standardpowergrid.jpg` and explains limitations of relying on immediate generation/demand matching without broad claims about every grid.
- Transition uses `lightning.mp4` and the phrase **“Efficiently Precise”**.
- BESS-benefit content uses `Bess1.jpg` and/or `Bess2.jpg`.
- AMOGHA feature section uses `BESSoverlay.mp4` alongside verified features from the system specification.
- Final section uses `citylights.jpg`, a centered action leading to `/mission-control`.
- Full console redesign, clearer navigation, and a restrained developer easter egg are in scope; redesign the AI chat as well.
- Use local project imagery and videos in place, with correct original filename casing. Do not replace them with stock media or duplicate them into a second asset folder.

## Claims and UX rules

1. Distinguish simulation from live operation everywhere, particularly within the chatbot and charts.
2. Reflect loading, offline, no-data, partial-model, request-error, and streaming states honestly.
3. Keep exact action signs and units aligned to the backend (battery charge vs discharge; MW vs MWh; SoC %).
4. Preserve all existing routes, handlers, endpoints, and keyboard/touch controls during a visual overhaul.
5. Marketing copy must be concise and technically grounded: BESS shifts energy through time and offers flexibility; it does not replace generation, transmission, or grid operation.
6. Treat forecast quantiles as uncertainty rather than precise predictions. The MILP is perfect-foresight benchmark headroom, not an attainable future promise.
7. Do not invent customers, savings, deployment status, model accuracy, impact statistics, testimonials, or third-party partnerships.
