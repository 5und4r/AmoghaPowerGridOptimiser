import React from 'react';
import { Flame, CloudRain, AlertOctagon, ThermometerSun, RefreshCcw, ShieldCheck } from 'lucide-react';

export default function ChaosPanel({
  chaosConfig = {
    price_multiplier: 1.0,
    solar_multiplier: 1.0,
    inverter_derate_mw: null,
    temp_offset_c: 0.0,
  },
  onChangeChaos = () => {},
  onResetChaos = () => {},
}) {
  const isHeatwave = chaosConfig.price_multiplier > 1.5;
  const isOvercast = chaosConfig.solar_multiplier < 0.5;
  const isChoked = chaosConfig.inverter_derate_mw !== null && chaosConfig.inverter_derate_mw < 1.0;
  const isThermalStress = chaosConfig.temp_offset_c > 5.0;

  const toggleHeatwave = () => {
    onChangeChaos({
      ...chaosConfig,
      price_multiplier: isHeatwave ? 1.0 : 2.5,
    });
  };

  const toggleOvercast = () => {
    onChangeChaos({
      ...chaosConfig,
      solar_multiplier: isOvercast ? 1.0 : 0.15,
    });
  };

  const toggleChoke = () => {
    onChangeChaos({
      ...chaosConfig,
      inverter_derate_mw: isChoked ? null : 0.5, // 20% of 2.5 MW
    });
  };

  const toggleThermalStress = () => {
    onChangeChaos({
      ...chaosConfig,
      temp_offset_c: isThermalStress ? 0.0 : 15.0,
    });
  };

  const isAnyChaosActive = isHeatwave || isOvercast || isChoked || isThermalStress;

  return (
    <div className="w-full rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4 shadow-[0_0_30px_rgba(0,0,0,0.5)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#1e2638] pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-[#f43f5e]" />
          <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
            CHAOS ENGINEERING & GRID STRESS INJECTOR
          </span>
          {isAnyChaosActive && (
            <span className="animate-pulse rounded bg-[#f43f5e]/20 px-2 py-0.5 font-mono-hud text-[10px] font-bold text-[#f43f5e] border border-[#f43f5e]/40">
              STRESS ACTIVE
            </span>
          )}
        </div>

        {isAnyChaosActive && (
          <button
            onClick={onResetChaos}
            className="flex items-center gap-1.5 rounded-lg border border-[#1e2638] bg-[#131722] px-2.5 py-1 font-mono-hud text-[11px] text-gray-300 hover:text-white hover:border-[#10b981] transition-all"
          >
            <RefreshCcw className="h-3 w-3" />
            <span>Restore Nominal Grid</span>
          </button>
        )}
      </div>

      {/* Tactile Chaos Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 1. Heatwave Spike */}
        <button
          onClick={toggleHeatwave}
          className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all active:scale-95 ${
            isHeatwave
              ? 'border-[#f59e0b] bg-[#f59e0b]/15 shadow-[0_0_20px_rgba(245,158,11,0.25)]'
              : 'border-[#1e2638] bg-[#131722] hover:border-gray-500'
          }`}
        >
          <div className="flex w-full items-center justify-between mb-2">
            <span className={`font-mono-hud text-[10px] font-bold uppercase ${isHeatwave ? 'text-[#f59e0b]' : 'text-gray-400'}`}>
              PRICE SURGE
            </span>
            <Flame className={`h-4 w-4 ${isHeatwave ? 'text-[#f59e0b] animate-bounce' : 'text-gray-500'}`} />
          </div>
          <div className="font-display text-sm font-bold text-white">Heatwave Demand Spike</div>
          <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
            {isHeatwave ? 'LMP Multiplier: 2.5× ($2,500/MWh)' : 'Inject 2.5× peak price surge'}
          </div>
        </button>

        {/* 2. Overcast Cloud Wall */}
        <button
          onClick={toggleOvercast}
          className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all active:scale-95 ${
            isOvercast
              ? 'border-[#00f0ff] bg-[#00f0ff]/15 shadow-[0_0_20px_rgba(0,240,255,0.25)]'
              : 'border-[#1e2638] bg-[#131722] hover:border-gray-500'
          }`}
        >
          <div className="flex w-full items-center justify-between mb-2">
            <span className={`font-mono-hud text-[10px] font-bold uppercase ${isOvercast ? 'text-[#00f0ff]' : 'text-gray-400'}`}>
              SOLAR COLLAPSE
            </span>
            <CloudRain className={`h-4 w-4 ${isOvercast ? 'text-[#00f0ff] animate-pulse' : 'text-gray-500'}`} />
          </div>
          <div className="font-display text-sm font-bold text-white">Overcast Cloud Wall</div>
          <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
            {isOvercast ? 'Irradiance: -85% Cut' : 'Drop solar generation to 15%'}
          </div>
        </button>

        {/* 3. Interconnect Choke */}
        <button
          onClick={toggleChoke}
          className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all active:scale-95 ${
            isChoked
              ? 'border-[#f43f5e] bg-[#f43f5e]/15 shadow-[0_0_20px_rgba(244,63,94,0.25)]'
              : 'border-[#1e2638] bg-[#131722] hover:border-gray-500'
          }`}
        >
          <div className="flex w-full items-center justify-between mb-2">
            <span className={`font-mono-hud text-[10px] font-bold uppercase ${isChoked ? 'text-[#f43f5e]' : 'text-gray-400'}`}>
              THROUGHPUT DERATE
            </span>
            <AlertOctagon className={`h-4 w-4 ${isChoked ? 'text-[#f43f5e] animate-ping' : 'text-gray-500'}`} />
          </div>
          <div className="font-display text-sm font-bold text-white">Interconnect Choke</div>
          <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
            {isChoked ? 'Throughput Capped: 0.50 MW (20%)' : 'Derate inverter to 0.5 MW'}
          </div>
        </button>

        {/* 4. Ambient Thermal Stress */}
        <button
          onClick={toggleThermalStress}
          className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all active:scale-95 ${
            isThermalStress
              ? 'border-[#8b5cf6] bg-[#8b5cf6]/15 shadow-[0_0_20px_rgba(139,92,246,0.25)]'
              : 'border-[#1e2638] bg-[#131722] hover:border-gray-500'
          }`}
        >
          <div className="flex w-full items-center justify-between mb-2">
            <span className={`font-mono-hud text-[10px] font-bold uppercase ${isThermalStress ? 'text-[#8b5cf6]' : 'text-gray-400'}`}>
              HVAC STRESS
            </span>
            <ThermometerSun className={`h-4 w-4 ${isThermalStress ? 'text-[#8b5cf6] animate-pulse' : 'text-gray-500'}`} />
          </div>
          <div className="font-display text-sm font-bold text-white">Ambient Heat Wave</div>
          <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
            {isThermalStress ? 'Ambient Offset: +15°C Thermal Load' : 'Test cell cooling at +15°C'}
          </div>
        </button>
      </div>
    </div>
  );
}
