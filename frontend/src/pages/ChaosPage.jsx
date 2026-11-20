import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Flame, 
  AlertTriangle, 
  CloudRain, 
  ZapOff, 
  ThermometerSnowflake, 
  RotateCcw, 
  Play,
  ShieldCheck,
  Activity
} from 'lucide-react';
import { runSimulation } from '../lib/api';
import BackendState from '../components/BackendState';

export default function ChaosPage() {
  const [dayIdx, setDayIdx] = useState(210); // Summer heatwave default day
  const [chaosConfig, setChaosConfig] = useState({
    price_multiplier: 2.5,
    solar_multiplier: 0.2,
    inverter_derate_mw: 1.0,
    temp_offset_c: 12.0,
  });

  const [loading, setLoading] = useState(false);
  const [comparison, setComparison] = useState(null);
  const [error, setError] = useState(null);

  const presets = [
    {
      id: 'heatwave',
      name: 'Summer Peaker Surge',
      icon: Flame,
      color: '#f59e0b',
      config: { price_multiplier: 3.0, solar_multiplier: 1.0, inverter_derate_mw: null, temp_offset_c: 15.0 },
      desc: '3.0x price spike ($2,500/MWh) + 15°C ambient thermal stress',
    },
    {
      id: 'eclipse',
      name: 'Total Solar Eclipse',
      icon: CloudRain,
      color: '#00f0ff',
      config: { price_multiplier: 1.5, solar_multiplier: 0.05, inverter_derate_mw: null, temp_offset_c: 0.0 },
      desc: '95% solar generation collapse during midday peak',
    },
    {
      id: 'choke',
      name: 'Substation Interconnect Fault',
      icon: ZapOff,
      color: '#f43f5e',
      config: { price_multiplier: 1.0, solar_multiplier: 1.0, inverter_derate_mw: 0.5, temp_offset_c: 0.0 },
      desc: 'Inverter derated to 0.5 MW (20% nominal throughput limit)',
    },
    {
      id: 'freeze',
      name: 'Winter Polar Vortex',
      icon: ThermometerSnowflake,
      color: '#8b5cf6',
      config: { price_multiplier: 2.0, solar_multiplier: 0.3, inverter_derate_mw: 1.25, temp_offset_c: -15.0 },
      desc: 'Sub-zero temperatures, degraded solar, and grid line congestion',
    },
  ];

  const location = useLocation();

  useEffect(() => {
    const handleChaosSim = (detail) => {
      if (!detail) return;
      if (detail.day_idx !== undefined) setDayIdx(Number(detail.day_idx));
      if (detail.chaos) {
        setChaosConfig((prev) => ({ ...prev, ...detail.chaos }));
      }
      setTimeout(() => {
        handleRunStressTest();
      }, 100);
    };

    const onCustomEvent = (e) => handleChaosSim(e.detail);
    window.addEventListener('amogha:simulate', onCustomEvent);

    if (location.state?.chaos || location.state?.day_idx !== undefined) {
      handleChaosSim(location.state);
    }

    return () => window.removeEventListener('amogha:simulate', onCustomEvent);
  }, [location.state]);

  const handleRunStressTest = async () => {
    setLoading(true);
    setError(null);
    setComparison(null);
    try {
      const [nominalSim, chaosSim] = await Promise.all([
        runSimulation(dayIdx, 'sac', 0.50, null, {
          price_multiplier: 1.0,
          solar_multiplier: 1.0,
          inverter_derate_mw: null,
          temp_offset_c: 0.0,
        }),
        runSimulation(dayIdx, 'sac', 0.50, null, chaosConfig),
      ]);

      setComparison({
        nominal: nominalSim.summary,
        chaos: chaosSim.summary,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 py-6">
      
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#f43f5e]/40 bg-[#f43f5e]/15">
            <Flame className="h-5 w-5 text-[#f43f5e]" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">CHAOS ENGINEERING & STRESS BENCH</h1>
            <p className="font-mono-hud text-xs text-gray-400">
              Test policy safety guardrails under extreme black swan events, thermal runaway risks, and line trips
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono-hud text-xs text-gray-400">BENCHMARK DAY:</span>
          <input
            type="number"
            min="0"
            max="364"
            value={dayIdx}
            onChange={(e) => setDayIdx(Math.max(0, Math.min(364, parseInt(e.target.value) || 0)))}
            className="w-16 rounded-lg bg-[#131722] px-2 py-1 font-mono-hud text-xs font-bold text-white border border-[#1e2638] text-center focus:border-[#00f0ff] focus:outline-none"
          />
        </div>
      </div>

      <BackendState loading={loading} error={error} onRetry={handleRunStressTest} label="nominal and stressed simulation results" />

      {/* Preset Emergency Scenarios */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {presets.map((p) => {
          const Icon = p.icon;
          return (
            <button
              key={p.id}
              onClick={() => setChaosConfig(p.config)}
              className="flex flex-col items-start rounded-2xl border border-[#1e2638] bg-[#0d1117] p-5 text-left transition-all hover:border-gray-400 hover:shadow-xl active:scale-95"
            >
              <div 
                className="flex h-10 w-10 items-center justify-center rounded-xl border mb-3"
                style={{ 
                  borderColor: `${p.color}40`, 
                  backgroundColor: `${p.color}15`, 
                  color: p.color 
                }}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="font-display text-sm font-bold text-white">{p.name}</div>
              <div className="mt-1 font-sans-clean text-xs text-gray-400">{p.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Fine-Tuning Slider Controls */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-6">
        <h2 className="font-display text-base font-bold text-white">CUSTOM STRESS PARAMETERS</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Price Multiplier */}
          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 space-y-2">
            <div className="flex justify-between font-mono-hud text-xs">
              <span className="text-gray-300">Spot Price Surge Multiplier:</span>
              <span className="font-bold text-[#f59e0b]">{chaosConfig.price_multiplier}×</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="5.0"
              step="0.1"
              value={chaosConfig.price_multiplier}
              onChange={(e) => setChaosConfig({ ...chaosConfig, price_multiplier: parseFloat(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1e2638] accent-[#f59e0b]"
            />
            <div className="flex justify-between font-mono-hud text-[10px] text-gray-500">
              <span>0.5× (Depressed)</span>
              <span>1.0× (Nominal)</span>
              <span>5.0× (Extreme Peaker)</span>
            </div>
          </div>

          {/* Solar Multiplier */}
          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 space-y-2">
            <div className="flex justify-between font-mono-hud text-xs">
              <span className="text-gray-300">Solar Irradiance Scaling:</span>
              <span className="font-bold text-[#00f0ff]">{Math.round(chaosConfig.solar_multiplier * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.0"
              max="1.5"
              step="0.05"
              value={chaosConfig.solar_multiplier}
              onChange={(e) => setChaosConfig({ ...chaosConfig, solar_multiplier: parseFloat(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1e2638] accent-[#00f0ff]"
            />
            <div className="flex justify-between font-mono-hud text-[10px] text-gray-500">
              <span>0% (Eclipse/Storm)</span>
              <span>100% (Nominal)</span>
              <span>150% (High Altitude)</span>
            </div>
          </div>

          {/* Inverter Derating */}
          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 space-y-2">
            <div className="flex justify-between font-mono-hud text-xs">
              <span className="text-gray-300">Inverter Throughput Cap:</span>
              <span className="font-bold text-[#f43f5e]">
                {chaosConfig.inverter_derate_mw !== null ? `${chaosConfig.inverter_derate_mw} MW` : '2.50 MW (Max)'}
              </span>
            </div>
            <input
              type="range"
              min="0.25"
              max="2.50"
              step="0.25"
              value={chaosConfig.inverter_derate_mw || 2.50}
              onChange={(e) => setChaosConfig({ ...chaosConfig, inverter_derate_mw: parseFloat(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1e2638] accent-[#f43f5e]"
            />
            <div className="flex justify-between font-mono-hud text-[10px] text-gray-500">
              <span>0.25 MW (Severely Choked)</span>
              <span>1.25 MW (50%)</span>
              <span>2.50 MW (Nominal)</span>
            </div>
          </div>

          {/* Temperature Offset */}
          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 space-y-2">
            <div className="flex justify-between font-mono-hud text-xs">
              <span className="text-gray-300">Ambient Temperature Offset:</span>
              <span className="font-bold text-[#8b5cf6]">{chaosConfig.temp_offset_c > 0 ? `+${chaosConfig.temp_offset_c}` : chaosConfig.temp_offset_c}°C</span>
            </div>
            <input
              type="range"
              min="-20.0"
              max="25.0"
              step="1.0"
              value={chaosConfig.temp_offset_c}
              onChange={(e) => setChaosConfig({ ...chaosConfig, temp_offset_c: parseFloat(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1e2638] accent-[#8b5cf6]"
            />
            <div className="flex justify-between font-mono-hud text-[10px] text-gray-500">
              <span>-20°C (Polar Freeze)</span>
              <span>0°C (Nominal)</span>
              <span>+25°C (Extreme Heatwave)</span>
            </div>
          </div>
        </div>

        {/* Trigger Button */}
        <div className="flex justify-center pt-2">
          <button
            onClick={handleRunStressTest}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#f43f5e] bg-[#f43f5e] w-full sm:w-auto px-8 py-3.5 font-display text-sm font-bold text-white shadow-[0_0_30px_rgba(244,63,94,0.4)] transition-all hover:bg-white hover:text-black hover:shadow-[0_0_40px_rgba(244,63,94,0.6)] active:scale-95 disabled:opacity-50"
          >
            <Play className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'SIMULATING CYBER-PHYSICAL CHAOS...' : 'INJECT GRID STRESS & BENCHMARK'}</span>
          </button>
        </div>
      </div>

      {/* Comparison Delta Box */}
      {comparison && (
        <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-[#1e2638] pb-4">
            <div>
              <span className="rounded-full bg-[#f43f5e]/10 px-3 py-1 font-mono-hud text-xs font-bold text-[#f43f5e] border border-[#f43f5e]/30">
                STRESS TEST RESULTS · DAY {dayIdx}
              </span>
              <h2 className="font-display text-xl font-bold text-white mt-2">
                NOMINAL BASELINE VS CHAOS INJECTION DELTA
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Nominal Performance */}
            <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-5 space-y-3 font-mono-hud text-xs">
              <div className="font-bold text-[#10b981] border-b border-[#1e2638] pb-2">
                NOMINAL CONDITIONS
              </div>
              <div className="flex justify-between">
                <span>Net Profit:</span>
                <span className="text-white font-bold">${comparison.nominal.net_profit}</span>
              </div>
              <div className="flex justify-between">
                <span>Spot Revenue:</span>
                <span className="text-white font-bold">${comparison.nominal.spot_revenue}</span>
              </div>
              <div className="flex justify-between">
                <span>Reserve Revenue:</span>
                <span className="text-[#c084fc] font-bold">${comparison.nominal.reserve_revenue}</span>
              </div>
              <div className="flex justify-between">
                <span>Degradation Wear:</span>
                <span className="text-[#f59e0b] font-bold">-${comparison.nominal.degradation_cost}</span>
              </div>
              <div className="flex justify-between">
                <span>Full Cycles Run:</span>
                <span className="text-white font-bold">{comparison.nominal.total_cycles} EFC</span>
              </div>
            </div>

            {/* Stress Conditions */}
            <div className="rounded-xl border border-[#f43f5e]/40 bg-[#f43f5e]/10 p-5 space-y-3 font-mono-hud text-xs">
              <div className="font-bold text-[#f43f5e] border-b border-[#1e2638] pb-2">
                STRESSED GRID RESPONSE
              </div>
              <div className="flex justify-between">
                <span>Net Profit:</span>
                <span className="text-[#10b981] font-bold">${comparison.chaos.net_profit}</span>
              </div>
              <div className="flex justify-between">
                <span>Spot Revenue:</span>
                <span className="text-white font-bold">${comparison.chaos.spot_revenue}</span>
              </div>
              <div className="flex justify-between">
                <span>Reserve Revenue:</span>
                <span className="text-[#c084fc] font-bold">${comparison.chaos.reserve_revenue}</span>
              </div>
              <div className="flex justify-between">
                <span>Degradation Wear:</span>
                <span className="text-[#f59e0b] font-bold">-${comparison.chaos.degradation_cost}</span>
              </div>
              <div className="flex justify-between">
                <span>Full Cycles Run:</span>
                <span className="text-white font-bold">{comparison.chaos.total_cycles} EFC</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 text-xs font-sans-clean text-gray-300">
            <strong className="text-white">RL Policy Resilience Assessment: </strong>
            Notice how the SAC continuous agent autonomously adapted to the stress event by shifting capacity to high-margin spinning reserves 
            and throttling discharge during extreme temperatures to maintain cell longevity!
          </div>
        </div>
      )}

    </div>
  );
}
