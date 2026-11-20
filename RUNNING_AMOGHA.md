# Running AMOGHA locally on Windows

Run the API and web app in **two separate PowerShell windows**. Keep both running while you use the app. All commands below use the existing project folders; no frontend copy or alternate app is created.

## 0. Check Python

This project was checked with Python 3.12. The Windows Python launcher on this computer currently points to a Python executable that cannot start. Install Python 3.12 from [python.org/downloads/windows](https://www.python.org/downloads/windows/) (enable **Add python.exe to PATH**), then open a new PowerShell window and confirm:

```powershell
py -3.12 --version
```

If the launcher still cannot find Python, use `python --version` and replace each `py -3.12` below with `python`.

## 1. Start the FastAPI backend

In the first PowerShell window:

```powershell
cd "C:\Users\SundaraRaaman K S\Desktop\Apps\Projects\AmoghaPowerGridOptimizer"
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn server.main:app --reload --host 127.0.0.1 --port 8000
```

The backend loads the existing annual dataset and model checkpoints during startup. Wait for Uvicorn to report that the application has started. Test the health endpoint in a browser at <http://127.0.0.1:8000/api/status> or the interactive API documentation at <http://127.0.0.1:8000/docs>.

### Enable the included neural checkpoints (recommended)

The application will still serve market, forecast-fallback, heuristic, MILP and analytical XAI features without PyTorch. To load the project's existing `models/checkpoints/forecaster.pt` and `sac_policy.pt` files, run this once with `.venv` activated:

```powershell
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
```

Restart Uvicorn after installing. Confirm `/api/status` reports both `models_loaded.forecaster` and `models_loaded.sac_policy` as `true`. No Groq, Gemini or NREL keys are required for the local core application; without LLM keys, explanations use the built-in analytical engine. The checked-in/cached market dataset is CAISO-aligned synthetic data, not a live CAISO or NREL feed.

## 2. Start the frontend

In a second PowerShell window:

```powershell
cd "C:\Users\SundaraRaaman K S\Desktop\Apps\Projects\AmoghaPowerGridOptimizer\frontend"
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1 --port 5173
```

Open the local URL Vite prints (normally <http://127.0.0.1:5173>). The frontend uses Vite's same-origin `/api` and `/ws` proxy, so it remains connected if Vite chooses a different available port. The API client also displays the server's error detail and a backend-start hint if the service is unavailable.

## 3. Theme and data notes

Use the sun/moon control in the landing-page or operations navigation to switch themes. The selection is saved in this browser and applies across the app.

The landing page is an explanatory product story. Live API-backed operations and charts are available from **Explore Mission Control**. Benchmark output includes the HiGHS MILP, the available heuristic baselines, and the SAC checkpoint only when that model is loaded; the interface now shows unavailable model data as unavailable rather than fabricating metrics.

## Troubleshooting

- **Python command fails:** install/reinstall Python 3.12 from python.org and enable PATH integration, then reopen PowerShell.
- **`ModuleNotFoundError`:** activate `.venv` in that terminal and run `python -m pip install -r requirements.txt` again.
- **API unavailable in the app:** leave the backend terminal running and verify <http://127.0.0.1:8000/api/status>.
- **Market data says unavailable:** review the backend startup output and `logs/amogha.log`; the status response includes `dataset_loaded`.
- **SAC / forecaster unavailable:** install the CPU PyTorch package above, restart the backend, and check `models_loaded` in the status response.
- **Chat replies use analytical explanations:** that is the offline default; provider API keys are optional and are not needed for the simulation API.
