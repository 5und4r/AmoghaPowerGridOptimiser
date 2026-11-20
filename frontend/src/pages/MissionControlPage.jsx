import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Activity, 
  Sparkles, 
  Flame, 
  LineChart as LineChartIcon, 
  RotateCcw, 
  Layers,
  Cpu,
  TrendingUp,
  AlertCircle
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid 
} from 'recharts';
import TopologyCanvas from '../components/TopologyCanvas';
import ControlCockpit from '../components/ControlCockpit';
import FinancialLedger from '../components/FinancialLedger';
import ChaosPanel from '../components/ChaosPanel';
import XAIDrawer from '../components/XAIDrawer';
import BackendState from '../components/BackendState';
import { runSimulation, fetchMarketDay } from '../lib/api';

export default function MissionControlPage({ onOpenXAI = null, onTelemetryUpdate = null }) {
  // Core state
  const [dayIdx, setDayIdx] = useState(100);
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(5);
  const [mode, setMode] = useState('sac');
  
  // Chaos configuration
  const [chaosConfig, setChaosConfig] = useState({
    price_multiplier: 1.0,
    solar_multiplier: 1.0,
    inverter_derate_mw: null,
    temp_offset_c: 0.0,
  });

  // Simulation data & telemetry
  const [simulationData, setSimulationData] = useState(null);
  const [marketDay, setMarketDay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // XAI Drawer state
  const [xaiOpen, setXaiOpen] = useState(false);

  // Listen for AI-driven simulation commands (from AMOGHAChat or navigation state)
  const location = useLocation();
  useEffect(() => {
    const handleSimEvent = (detail) => {
      if (!detail) return;
      if (detail.day_idx !== undefined) setDayIdx(Number(detail.day_idx));
      if (detail.chaos) setChaosConfig((prev) => ({ ...prev, ...detail.chaos }));
      if (detail.mode) setMode(detail.mode);
      if (detail.auto_play) {
        setCurrentStep(0);
        setIsPlaying(true);
      }
    };

    const onCustomEvent = (e) => handleSimEvent(e.detail);
    window.addEventListener('amogha:simulate', onCustomEvent);

    if (location.state?.day_idx !== undefined) {
      handleSimEvent(location.state);
    }

    return () => window.removeEventListener('amogha:simulate', onCustomEvent);
  }, [location.state]);

  // Fetch / Run simulation whenever dayIdx, mode, or chaos changes
  const executeSim = async () => {
    setLoading(true);
    setError(null);
    setSimulationData(null);
    setMarketDay(null);
    setIsPlaying(false);
    try {
      const [simRes, marketRes] = await Promise.all([
        runSimulation(dayIdx, mode, 0.50, null, chaosConfig),
        fetchMarketDay(dayIdx),
      ]);
      setSimulationData(simRes);
      setMarketDay(marketRes);
      setCurrentStep(0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    executeSim();
  }, [dayIdx, mode, chaosConfig]);

  // Playback timer loop
  useEffect(() => {
    if (!isPlaying) return;

    // Interval time based on speed multiplier (e.g. 10x = 250ms, 60x = 42ms)
    const intervalMs = Math.max(30, Math.floor(1000 / speed));
    const timer = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= 95) {
          setIsPlaying(false);
          return 95;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isPlaying, speed]);

  // Current frame and running ledger are derived exclusively from API data.
  const currentFrame = simulationData?.trajectory?.[currentStep] || null;
  const visibleTrajectory = simulationData?.trajectory?.slice(0, currentStep + 1) || [];
  const sumThroughCurrentStep = (key) => visibleTrajectory.reduce((total, frame) => total + (Number(frame[key]) || 0), 0);

  const cumulativeMetrics = {
    cumulative_profit: currentFrame?.cumulative_profit ?? 0,
    spot_revenue: sumThroughCurrentStep('step_spot_revenue'),
    reserve_revenue: sumThroughCurrentStep('step_reserve_revenue'),
    degradation_cost: sumThroughCurrentStep('step_degradation_cost'),
    hvac_cost: sumThroughCurrentStep('step_hvac_cost'),
    soc: currentFrame?.soc ?? 0,
    battery_temp_c: currentFrame?.battery_temp_c ?? 0,
  };

  useEffect(() => {
    if (currentFrame && onTelemetryUpdate) onTelemetryUpdate(currentFrame);
  }, [currentFrame, onTelemetryUpdate]);

  // Prepare chart series (all 96 intervals)
  const chartData = (simulationData?.trajectory || []).map((t, idx) => ({
    hour: `${Math.floor(t.hour)}:${String((idx % 4) * 15).padStart(2, '0')}`,
    spotPrice: t.spot_price,
    solarGen: t.solar_gen,
    powerMw: t.power_mw,
    socPercent: Math.round(t.soc * 100),
    tempC: t.battery_temp_c,
    profit: t.cumulative_profit,
  }));

  return (
    <div className="mission-control-root space-y-6 py-4">
      {!simulationData ? (
        <BackendState loading={loading} error={error} onRetry={executeSim} label="market data and a battery simulation" />
      ) : null}
      {simulationData && error ? (
        <BackendState loading={false} error={error} onRetry={executeSim} label="simulation data" />
      ) : null}
      {simulationData && (
      <>
      
      {/* Top Banner & Quick Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1e2638] bg-[#0d1117] px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00f0ff]/40 bg-[#00f0ff]/10">
            <Activity className="h-5 w-5 text-[#00f0ff]" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold text-white">MISSION CONTROL CENTER</h1>
            <p className="font-mono-hud text-[11px] text-gray-400">
              Cyber-Physical Digital Twin Flight Simulator · ASTM E1049-85 Rainflow Enabled
            </p>
            <p className="font-mono-hud text-[10px] text-gray-500">
              Backend dataset · Day {marketDay?.day_idx ?? dayIdx} · {marketDay?.total_intervals ?? 0} intervals
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setXaiOpen(true)}
            className="flex items-center gap-2 rounded-xl border border-[#8b5cf6]/50 bg-[#8b5cf6]/15 px-3 py-1.5 font-display text-xs font-bold text-[#c084fc] shadow-[0_0_15px_rgba(139,92,246,0.2)] hover:bg-[#8b5cf6]/25 transition-all"
          >
            <Sparkles className="h-4 w-4 text-[#c084fc] animate-pulse" />
            <span>INSPECT STEP XAI</span>
          </button>
        </div>
      </div>

      {/* Financial Ledger (Live 5-Card P&L) */}
      <FinancialLedger metrics={cumulativeMetrics} />

      {/* Main Center Grid: Topology Canvas + Live Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left / Center 7 cols: Interactive Power-Flow Canvas */}
        <div className="lg:col-span-7 space-y-6">
          <TopologyCanvas 
            telemetry={currentFrame} 
            mode={`${mode.toUpperCase()} · Step ${currentStep + 1}/96`} 
          />

          {/* Market Flight Scrubber */}
          <ControlCockpit
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying(!isPlaying)}
            currentStep={currentStep}
            onSeek={(s) => setCurrentStep(s)}
            speed={speed}
            onChangeSpeed={(sp) => setSpeed(sp)}
            dayIdx={dayIdx}
            onChangeDay={(d) => setDayIdx(d)}
            mode={mode}
            onChangeMode={(m) => setMode(m)}
            onReset={() => {
              setCurrentStep(0);
              setIsPlaying(false);
            }}
          />

          {/* Chaos Engineering Panel */}
          <ChaosPanel
            chaosConfig={chaosConfig}
            onChangeChaos={(c) => setChaosConfig(c)}
            onResetChaos={() => setChaosConfig({
              price_multiplier: 1.0,
              solar_multiplier: 1.0,
              inverter_derate_mw: null,
              temp_offset_c: 0.0,
            })}
          />
        </div>

        {/* Right 5 cols: Telemetry Curves & Trajectory Graphs */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Chart 1: CAISO Spot Price & Dispatched Power */}
          <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4">
            <div className="flex items-center justify-between border-b border-[#1e2638] pb-2.5 mb-3 font-mono-hud text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-[#00f0ff]" />
                LMP PRICE & DISPATCH POWER
              </span>
              <span className="text-gray-400">96 Intervals (24h)</span>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00f0ff" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#00f0ff" stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2638" vertical={false} />
                  <XAxis dataKey="hour" stroke="#64748b" fontSize={9} interval={16} />
                  <YAxis stroke="#64748b" fontSize={9} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#08090d', borderColor: '#1e2638', fontSize: 11 }}
                  />
                  <Area type="monotone" dataKey="spotPrice" stroke="#00f0ff" fill="url(#priceGrad)" name="Spot Price ($/MWh)" />
                  <Line type="monotone" dataKey="powerMw" stroke="#10b981" strokeWidth={2} dot={false} name="Power Dispatched (MW)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            
            {/* Current step marker readout */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-hud text-[11px] text-gray-400 bg-[#131722] p-2 rounded-lg">
              <div>Spot: <span className="text-[#00f0ff] font-bold">${currentFrame.spot_price}/MWh</span></div>
              <div>Dispatch: <span className="text-[#10b981] font-bold">{currentFrame.power_mw} MW</span></div>
              <div>Solar: <span className="text-[#f59e0b] font-bold">{currentFrame.solar_gen} MW</span></div>
            </div>
          </div>

          {/* Chart 2: Battery State of Charge (SoC) & Temperature */}
          <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4">
            <div className="flex items-center justify-between border-b border-[#1e2638] pb-2.5 mb-3 font-mono-hud text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-[#10b981]" />
                STATE OF CHARGE & CELL TEMP
              </span>
              <span className="text-gray-400">DoD Cushion</span>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2638" vertical={false} />
                  <XAxis dataKey="hour" stroke="#64748b" fontSize={9} interval={16} />
                  <YAxis stroke="#64748b" fontSize={9} domain={[0, 100]} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#08090d', borderColor: '#1e2638', fontSize: 11 }}
                  />
                  <Line type="monotone" dataKey="socPercent" stroke="#10b981" strokeWidth={2.5} dot={false} name="SoC (%)" />
                  <Line type="monotone" dataKey="tempC" stroke="#f59e0b" strokeWidth={1.5} dot={false} name="Cell Temp (°C)" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-hud text-[11px] text-gray-400 bg-[#131722] p-2 rounded-lg">
              <div>SoC: <span className="text-[#10b981] font-bold">{Math.round(currentFrame.soc * 100)}%</span></div>
              <div>Cell Temp: <span className="text-[#f59e0b] font-bold">{currentFrame.battery_temp_c}°C</span></div>
              <div>Ambient: <span className="text-gray-300 font-bold">{currentFrame.ambient_temp_c}°C</span></div>
            </div>
          </div>

          {/* Simulation Summary Box */}
          {simulationData?.summary && (
            <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4 font-mono-hud text-xs">
              <div className="font-bold text-white mb-2 flex items-center justify-between">
                <span>EPISODE 24-HOUR BALANCE</span>
                <span className="text-[#10b981]">{simulationData.summary.mode.toUpperCase()}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-gray-300">
                <div>Net Profit: <span className="text-[#10b981] font-bold">${simulationData.summary.net_profit}</span></div>
                <div>Full Cycles: <span className="text-white font-bold">{simulationData.summary.total_cycles} EFC</span></div>
                <div>Spot Revenue: <span className="text-white font-bold">${simulationData.summary.spot_revenue}</span></div>
                <div>Throughput: <span className="text-white font-bold">{simulationData.summary.throughput_mwh} MWh</span></div>
                <div>Reserve Rev: <span className="text-[#c084fc] font-bold">${simulationData.summary.reserve_revenue}</span></div>
                <div>Wear Cost: <span className="text-[#f59e0b] font-bold">-${simulationData.summary.degradation_cost}</span></div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Pervasive XAI Drawer */}
      <XAIDrawer
        isOpen={xaiOpen}
        onClose={() => setXaiOpen(false)}
        telemetry={currentFrame}
        action={currentFrame.action || [0.0, 0.5]}
      />
      </>
      )}
    </div>
  );
}
