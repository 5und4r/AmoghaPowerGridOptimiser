/**
 * AMOGHA API & WebSocket Telemetry Client.
 * Development requests use Vite's same-origin /api and /ws proxy, regardless
 * of which port Vite selected. Set VITE_API_BASE_URL / VITE_WS_BASE_URL only
 * when the frontend and backend are deployed on different origins.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const DERIVED_WS_BASE = API_BASE.startsWith('http')
  ? API_BASE.replace(/^http/i, 'ws')
  : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
const WS_BASE = (import.meta.env.VITE_WS_BASE_URL || DERIVED_WS_BASE).replace(/\/+$/, '');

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

export async function executeStep(stepIdx, action, currentSoc, currentTemp, dayIdx, chaos = null) {
  const data = await requestJson('/api/step', {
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
  if (data?.explanation) {
    console.log(
      `[AMOGHA XAI] Step ${stepIdx} -> tier=${data.explanation.tier_used} | model=${data.explanation.model_used || data.explanation.tier_used} | latency=${data.explanation.latency_ms}ms`,
    );
  }
  return data;
}

export function fetchBenchmarks(dayIdx) {
  return requestJson(`/api/benchmark/${dayIdx}`);
}

export async function requestExplanation(telemetry, action, forceTier = null) {
  const data = await requestJson('/api/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telemetry, action, force_tier: forceTier }),
  });
  console.log(
    `[AMOGHA XAI] Explain -> tier=${data?.tier_used} | model=${data?.model_used || data?.tier_used} | latency=${data?.latency_ms}ms`,
  );
  return data;
}

export async function sendChatMessage(message, history, context) {
  const data = await requestJson('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history, context }),
  });
  console.log(
    `[AMOGHA XAI] Chat -> tier=${data?.tier_used} | model=${data?.model_used || data?.tier_used} | latency=${Math.round(Number(data?.latency_ms || 0))}ms`,
  );
  return data;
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
