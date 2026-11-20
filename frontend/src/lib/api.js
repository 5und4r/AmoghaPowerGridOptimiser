/**
 * AMOGHA API & WebSocket Telemetry Client.
 * Development requests use Vite's same-origin /api and /ws proxy, regardless
 * of which port Vite selected. Set VITE_API_BASE_URL / VITE_WS_BASE_URL only
 * when the frontend and backend are deployed on different origins.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const WS_BASE = (
  import.meta.env.VITE_WS_BASE_URL
  || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
).replace(/\/+$/, '');

async function requestJson(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch (cause) {
    throw new Error(
      `Cannot reach the AMOGHA API (${path}). Start FastAPI from the project root with: py -m uvicorn server.main:app --reload --host 127.0.0.1 --port 8000.`,
      { cause },
    );
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = typeof payload?.detail === 'string'
      ? payload.detail
      : payload?.detail?.message || payload?.message || response.statusText || 'Request failed';
    throw new Error(`AMOGHA API ${response.status}: ${detail}`);
  }
  return payload;
}

export function fetchSystemStatus() {
  return requestJson('/api/status');
}

export function fetchMarketDay(dayIdx) {
  return requestJson(`/api/market/day/${dayIdx}`);
}

export function fetchForecast(dayIdx) {
  return requestJson(`/api/forecast/${dayIdx}`);
}

export function runSimulation(dayIdx, mode = 'sac', initialSoc = 0.5, actions = null, chaos = null) {
  return requestJson(`/api/simulate/day/${dayIdx}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode,
      initial_soc: initialSoc,
      actions,
      chaos: chaos || {
        price_multiplier: 1.0,
        solar_multiplier: 1.0,
        inverter_derate_mw: null,
        temp_offset_c: 0.0,
      },
    }),
  });
}

export function executeStep(stepIdx, action, currentSoc, currentTemp, dayIdx, chaos = null) {
  return requestJson('/api/step', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      step_idx: stepIdx,
      action,
      current_soc: currentSoc,
      current_temp: currentTemp,
      day_idx: dayIdx,
      chaos: chaos || {
        price_multiplier: 1.0,
        solar_multiplier: 1.0,
        inverter_derate_mw: null,
        temp_offset_c: 0.0,
      },
    }),
  });
}

export function fetchBenchmarks(dayIdx) {
  return requestJson(`/api/benchmark/${dayIdx}`);
}

export function requestExplanation(telemetry, action, forceTier = null) {
  return requestJson('/api/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telemetry, action, force_tier: forceTier }),
  });
}

export function sendChatMessage(message, history, context) {
  return requestJson('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history, context }),
  });
}

export function createTelemetryWebSocket(onMessage, onOpen, onClose, onError) {
  const ws = new WebSocket(`${WS_BASE}/ws/telemetry`);

  ws.onopen = () => onOpen?.();
  ws.onmessage = (event) => {
    try {
      onMessage?.(JSON.parse(event.data));
    } catch (error) {
      console.error('AMOGHA WebSocket parse error', error);
    }
  };
  ws.onclose = () => onClose?.();
  ws.onerror = (error) => onError?.(error);

  return {
    send: (command) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(command));
    },
    close: () => ws.close(),
    getReadyState: () => ws.readyState,
  };
}
