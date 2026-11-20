import React from 'react';
import { DollarSign, Battery, TrendingUp, AlertTriangle, ShieldCheck, Thermometer } from 'lucide-react';

export default function FinancialLedger({
  metrics = {
    cumulative_profit: 482.50,
    spot_revenue: 540.20,
    reserve_revenue: 125.80,
    degradation_cost: 142.10,
    hvac_cost: 41.40,
    soc: 0.65,
    battery_temp_c: 28.5,
    cycles: 0.84,
  }
}) {
  const profit = metrics.cumulative_profit ?? 0;
  const isProfitable = profit >= 0;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 w-full">
      {/* 1. Net Cumulative Economic Profit */}
      <div className={`col-span-2 lg:col-span-1 rounded-2xl border p-4 backdrop-blur shadow-lg transition-all min-w-0 ${
        isProfitable 
          ? 'border-[#10b981]/40 bg-[#10b981]/10 shadow-[0_0_20px_rgba(16,185,129,0.15)]' 
          : 'border-[#f43f5e]/40 bg-[#f43f5e]/10 shadow-[0_0_20px_rgba(244,63,94,0.15)]'
      }`}>
        <div className="flex items-center justify-between">
          <span className="font-mono-hud text-[11px] text-gray-400">NET CUMULATIVE PROFIT</span>
          <DollarSign className={`h-4 w-4 ${isProfitable ? 'text-[#10b981]' : 'text-[#f43f5e]'}`} />
        </div>
        <div className={`mt-2 font-display text-xl sm:text-2xl font-bold tracking-tight break-words ${
          isProfitable ? 'text-[#10b981]' : 'text-[#f43f5e]'
        }`}>
          {profit >= 0 ? '+' : ''}${Number(profit).toFixed(2)}
        </div>
        <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
          Net Arbitrage After Wear
        </div>
      </div>

      {/* 2. Spot Market Arbitrage Cashflow */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4 backdrop-blur shadow-md min-w-0">
        <div className="flex items-center justify-between">
          <span className="font-mono-hud text-[11px] text-gray-400">SPOT ARBITRAGE</span>
          <TrendingUp className="h-4 w-4 text-[#00f0ff]" />
        </div>
        <div className="mt-2 font-display text-xl sm:text-2xl font-bold text-white tracking-tight break-words">
          +${Number(metrics.spot_revenue ?? 0).toFixed(2)}
        </div>
        <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
          CAISO Energy Dispatched
        </div>
      </div>

      {/* 3. Ancillary Frequency Reserve Income */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4 backdrop-blur shadow-md min-w-0">
        <div className="flex items-center justify-between">
          <span className="font-mono-hud text-[11px] text-gray-400">FREQUENCY RESERVE</span>
          <ShieldCheck className="h-4 w-4 text-[#8b5cf6]" />
        </div>
        <div className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#c084fc] tracking-tight break-words">
          +${Number(metrics.reserve_revenue ?? 0).toFixed(2)}
        </div>
        <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
          Spinning Reserve Standby
        </div>
      </div>

      {/* 4. ASTM E1049-85 Rainflow Battery Degradation Wear */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4 backdrop-blur shadow-md min-w-0">
        <div className="flex items-center justify-between">
          <span className="font-mono-hud text-[11px] text-gray-400">CELL WEAR COST</span>
          <AlertTriangle className="h-4 w-4 text-[#f59e0b]" />
        </div>
        <div className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#f59e0b] tracking-tight break-words">
          -${Number(metrics.degradation_cost ?? 0).toFixed(2)}
        </div>
        <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
          Rainflow Cycle Depreciation
        </div>
      </div>

      {/* 5. Parasitic HVAC & Thermal Load */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4 backdrop-blur shadow-md min-w-0">
        <div className="flex items-center justify-between">
          <span className="font-mono-hud text-[11px] text-gray-400">HVAC PARASITIC</span>
          <Thermometer className="h-4 w-4 text-[#06d6a0]" />
        </div>
        <div className="mt-2 font-display text-xl sm:text-2xl font-bold text-gray-300 tracking-tight break-words">
          -${Number(metrics.hvac_cost ?? 0).toFixed(2)}
        </div>
        <div className="mt-1 font-mono-hud text-[10px] text-gray-400">
          Cooling Chiller Auxiliary
        </div>
      </div>
    </div>
  );
}
