import React, { useState, useEffect } from 'react';
import { 
  Sliders, 
  Trophy, 
  User, 
  Cpu, 
  Workflow, 
  Sparkles, 
  TrendingUp, 
  ShieldAlert, 
  RotateCcw, 
  Play,
  ArrowRight
} from 'lucide-react';
import { runSimulation, fetchMarketDay } from '../lib/api';
import BackendState from '../components/BackendState';

export default function ArenaPage() {
  const [dayIdx, setDayIdx] = useState(100);
  const [marketData, setMarketData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketError, setMarketError] = useState(null);
  const [marketRetry, setMarketRetry] = useState(0);

  // 8 four-interval time blocks (covering 24 hours / 3 hours per block)
  // Each block has dispatch slider [-1.0 to 1.0] and reserve slider [0.0 to 1.0]
  const blockDefinitions = [
    { name: '00:00 - 03:00 (Night Off-Peak)', defaultDispatch: -0.2, defaultReserve: 0.8 },
    { name: '03:00 - 06:00 (Pre-Dawn Ramp)', defaultDispatch: -0.4, defaultReserve: 0.6 },
    { name: '06:00 - 09:00 (Morning Sunrise)', defaultDispatch: 0.0, defaultReserve: 0.8 },
    { name: '09:00 - 12:00 (Midday Solar Glut)', defaultDispatch: -0.9, defaultReserve: 0.1 },
    { name: '12:00 - 15:00 (Peak Duck Curve)', defaultDispatch: -0.9, defaultReserve: 0.1 },
    { name: '15:00 - 18:00 (Sunset Solar Drop)', defaultDispatch: 0.2, defaultReserve: 0.8 },
    { name: '18:00 - 21:00 (Evening Super Peak)', defaultDispatch: 1.0, defaultReserve: 0.0 },
    { name: '21:00 - 24:00 (Night Settling)', defaultDispatch: 0.3, defaultReserve: 0.7 },
  ];

  const [blocks, setBlocks] = useState(blockDefinitions);

  // Load market context
  useEffect(() => {
    let active = true;
    setMarketLoading(true);
    setMarketError(null);
    setMarketData(null);
    setResults(null);
    fetchMarketDay(dayIdx)
      .then((data) => { if (active) setMarketData(data); })
      .catch((error) => { if (active) setMarketError(error.message); })
      .finally(() => { if (active) setMarketLoading(false); });
    return () => { active = false; };
  }, [dayIdx, marketRetry]);

  const updateBlock = (index, field, value) => {
    setBlocks((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: parseFloat(value) };
      return copy;
    });
  };

  const setStrategyPreset = (type) => {
    if (type === 'duck_curve') {
      setBlocks(blockDefinitions);
    } else if (type === 'conservative') {
      setBlocks(blocks.map(b => ({ ...b, defaultDispatch: 0.0, defaultReserve: 0.9 })));
    } else if (type === 'aggressive') {
      setBlocks(blocks.map((b, i) => ({
        ...b,
        defaultDispatch: i === 3 || i === 4 ? -1.0 : i === 6 ? 1.0 : 0.0,
        defaultReserve: 0.0,
      })));
    }
  };

  // Convert 8 blocks into 96 intervals
  const compileActions = () => {
    const actions = [];
    blocks.forEach((b) => {
      // 12 intervals per 3-hour block
      for (let i = 0; i < 12; i++) {
        actions.push([b.defaultDispatch, b.defaultReserve]);
      }
    });
    return actions;
  };

  const handleRunTournament = async () => {
    setLoading(true);
    setMarketError(null);
    try {
      const userActions = compileActions();
      const [userSim, sacSim, milpSim] = await Promise.all([
        runSimulation(dayIdx, 'manual', 0.50, userActions),
        runSimulation(dayIdx, 'sac', 0.50),
        runSimulation(dayIdx, 'milp', 0.50),
      ]);

      setResults({
        user: userSim.summary,
        sac: sacSim.summary,
        milp: milpSim.summary,
      });
    } catch (err) {
      setMarketError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 py-6">
      
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#8b5cf6]/40 bg-[#8b5cf6]/15">
            <Trophy className="h-5 w-5 text-[#c084fc]" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">HUMAN VS MACHINE ARBITRAGE ARENA</h1>
            <p className="font-mono-hud text-xs text-gray-400">
              Test your trading instinct against the continuous SAC Reinforcement Learning Agent & HiGHS MILP Ceiling
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono-hud text-xs text-gray-400">TARGET DAY:</span>
          <input
            type="number"
            min="0"
            max="364"
            value={dayIdx}
            onChange={(e) => setDayIdx(Math.max(0, Math.min(364, parseInt(e.target.value) || 0)))}
            className="w-16 rounded-lg bg-[#131722] px-2 py-1 font-mono-hud text-xs font-bold text-white border border-[#1e2638] text-center focus:border-[#00f0ff] focus:outline-none"
          />
          {marketData ? <span className="font-mono-hud text-[10px] text-gray-500">Avg spot ${marketData.mean_spot_price}/MWh</span> : null}
        </div>
      </div>

      <BackendState
        loading={marketLoading}
        error={marketError}
        onRetry={() => (marketData ? handleRunTournament() : setMarketRetry((count) => count + 1))}
        label={`market data for day ${dayIdx}`}
      />

      {/* Strategy Control Sliders Grid */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2638] pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <User className="h-4 w-4 text-[#00f0ff]" />
              USER DISPATCH CONFIGURATOR (24-HOUR BLOCKS)
            </h2>
            <p className="font-mono-hud text-xs text-gray-400">
              Drag sliders: Dispatch [-1.0 Charge to +1.0 Discharge] and Reserve [0.0 to 1.0 Headroom]
            </p>
          </div>

          {/* Quick Strategy Presets */}
          <div className="flex items-center gap-2">
            <span className="font-mono-hud text-xs text-gray-400">PRESETS:</span>
            <button
              onClick={() => setStrategyPreset('duck_curve')}
              className="rounded-lg border border-[#1e2638] bg-[#131722] px-2.5 py-1 font-mono-hud text-xs text-gray-300 hover:text-white hover:border-[#00f0ff] transition-all"
            >
              Duck Curve
            </button>
            <button
              onClick={() => setStrategyPreset('conservative')}
              className="rounded-lg border border-[#1e2638] bg-[#131722] px-2.5 py-1 font-mono-hud text-xs text-gray-300 hover:text-white hover:border-[#8b5cf6] transition-all"
            >
              Max Reserve
            </button>
            <button
              onClick={() => setStrategyPreset('aggressive')}
              className="rounded-lg border border-[#1e2638] bg-[#131722] px-2.5 py-1 font-mono-hud text-xs text-gray-300 hover:text-white hover:border-[#f59e0b] transition-all"
            >
              Aggressive
            </button>
          </div>
        </div>

        {/* 8 Time Block Slider Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {blocks.map((block, idx) => {
            const isDischarge = block.defaultDispatch > 0;
            const isCharge = block.defaultDispatch < 0;

            return (
              <div key={idx} className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 space-y-3">
                <div className="flex items-center justify-between font-mono-hud text-xs">
                  <span className="font-bold text-white">{block.name}</span>
                </div>

                {/* Dispatch Slider */}
                <div>
                  <div className="flex justify-between font-mono-hud text-[11px] mb-1">
                    <span className="text-gray-400">Power Dispatch:</span>
                    <span className={`font-bold ${
                      isDischarge ? 'text-[#10b981]' : isCharge ? 'text-[#00f0ff]' : 'text-gray-400'
                    }`}>
                      {block.defaultDispatch > 0 ? `+${block.defaultDispatch.toFixed(2)} (SELL)` : block.defaultDispatch < 0 ? `${block.defaultDispatch.toFixed(2)} (BUY)` : '0.00 (HOLD)'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="-1.0"
                    max="1.0"
                    step="0.05"
                    value={block.defaultDispatch}
                    onChange={(e) => updateBlock(idx, 'defaultDispatch', e.target.value)}
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1e2638] accent-[#00f0ff]"
                  />
                  <div className="flex justify-between text-[9px] font-mono-hud text-gray-500 mt-0.5">
                    <span>-1.0 (Charge)</span>
                    <span>0.0</span>
                    <span>+1.0 (Sell)</span>
                  </div>
                </div>

                {/* Reserve Slider */}
                <div>
                  <div className="flex justify-between font-mono-hud text-[11px] mb-1">
                    <span className="text-gray-400">Reserve Headroom:</span>
                    <span className="font-bold text-[#c084fc]">{block.defaultReserve.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.0"
                    max="1.0"
                    step="0.05"
                    value={block.defaultReserve}
                    onChange={(e) => updateBlock(idx, 'defaultReserve', e.target.value)}
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1e2638] accent-[#8b5cf6]"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Big Action Button */}
        <div className="flex justify-center pt-2">
          <button
            onClick={handleRunTournament}
            disabled={loading || !marketData}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#00f0ff] bg-[#00f0ff] w-full sm:w-auto px-8 py-3.5 font-display text-sm font-bold text-black shadow-[0_0_30px_rgba(0,240,255,0.4)] transition-all hover:bg-white hover:shadow-[0_0_40px_rgba(0,240,255,0.6)] active:scale-95 disabled:opacity-50"
          >
            <Play className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'RUNNING DIGITAL TWIN TOURNAMENT...' : 'RUN HEAD-TO-HEAD TOURNAMENT'}</span>
          </button>
        </div>
      </div>

      {/* Tournament Scoreboard (Side-by-Side 3-Column Matrix) */}
      {results && (
        <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-6">
          <div className="text-center space-y-2">
            <span className="rounded-full bg-[#10b981]/10 px-3 py-1 font-mono-hud text-xs font-bold text-[#10b981] border border-[#10b981]/30">
              TOURNAMENT RESULTS COMPLETE · DAY {dayIdx}
            </span>
            <h2 className="font-display text-2xl font-bold text-white">HEAD-TO-HEAD ARBITRAGE LEADERBOARD</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* 1. Human Player Card */}
            <div className="rounded-2xl border border-[#00f0ff]/40 bg-[#131722] p-5 space-y-4 shadow-[0_0_20px_rgba(0,240,255,0.1)]">
              <div className="flex items-center justify-between border-b border-[#1e2638] pb-3">
                <div className="flex items-center gap-2">
                  <User className="h-5 w-5 text-[#00f0ff]" />
                  <span className="font-display font-bold text-white">HUMAN STRATEGY</span>
                </div>
                <span className="font-mono-hud text-[11px] text-[#00f0ff] bg-[#00f0ff]/10 px-2 py-0.5 rounded border border-[#00f0ff]/30">
                  Manual Dispatch
                </span>
              </div>

              <div className="text-center py-2">
                <div className="font-mono-hud text-xs text-gray-400">NET ARBITRAGE PROFIT</div>
                <div className={`font-display text-3xl font-bold mt-1 ${results.user.net_profit >= 0 ? 'text-[#10b981]' : 'text-[#f43f5e]'}`}>
                  ${results.user.net_profit.toFixed(2)}
                </div>
              </div>

              <div className="space-y-2 font-mono-hud text-xs border-t border-[#1e2638] pt-3 text-gray-300">
                <div className="flex justify-between">
                  <span>Gross Spot Revenue:</span>
                  <span className="text-white font-bold">${results.user.spot_revenue}</span>
                </div>
                <div className="flex justify-between">
                  <span>Reserve Revenue:</span>
                  <span className="text-[#c084fc] font-bold">${results.user.reserve_revenue}</span>
                </div>
                <div className="flex justify-between">
                  <span>Rainflow Battery Wear:</span>
                  <span className="text-[#f59e0b] font-bold">-${results.user.degradation_cost}</span>
                </div>
                <div className="flex justify-between">
                  <span>Full Cycles Run:</span>
                  <span className="text-white font-bold">{results.user.total_cycles} EFC</span>
                </div>
              </div>
            </div>

            {/* 2. Autonomous SAC Agent Card */}
            <div className="rounded-2xl border border-[#8b5cf6]/50 bg-[#8b5cf6]/10 p-5 space-y-4 shadow-[0_0_30px_rgba(139,92,246,0.2)]">
              <div className="flex items-center justify-between border-b border-[#1e2638] pb-3">
                <div className="flex items-center gap-2">
                  <Cpu className="h-5 w-5 text-[#c084fc]" />
                  <span className="font-display font-bold text-white">SAC AGENT (AI)</span>
                </div>
                <span className="font-mono-hud text-[11px] text-[#c084fc] bg-[#8b5cf6]/20 px-2 py-0.5 rounded border border-[#8b5cf6]/40">
                  Deep RL Brain
                </span>
              </div>

              <div className="text-center py-2">
                <div className="font-mono-hud text-xs text-gray-400">NET ARBITRAGE PROFIT</div>
                <div className="font-display text-3xl font-bold text-[#10b981] mt-1">
                  ${results.sac.net_profit.toFixed(2)}
                </div>
              </div>

              <div className="space-y-2 font-mono-hud text-xs border-t border-[#1e2638] pt-3 text-gray-300">
                <div className="flex justify-between">
                  <span>Gross Spot Revenue:</span>
                  <span className="text-white font-bold">${results.sac.spot_revenue}</span>
                </div>
                <div className="flex justify-between">
                  <span>Reserve Revenue:</span>
                  <span className="text-[#c084fc] font-bold">${results.sac.reserve_revenue}</span>
                </div>
                <div className="flex justify-between">
                  <span>Rainflow Battery Wear:</span>
                  <span className="text-[#f59e0b] font-bold">-${results.sac.degradation_cost}</span>
                </div>
                <div className="flex justify-between">
                  <span>Full Cycles Run:</span>
                  <span className="text-white font-bold">{results.sac.total_cycles} EFC</span>
                </div>
              </div>
            </div>

            {/* 3. HiGHS MILP Optimal Ceiling Card */}
            <div className="rounded-2xl border border-[#f59e0b]/40 bg-[#131722] p-5 space-y-4 shadow-[0_0_20px_rgba(245,158,11,0.1)]">
              <div className="flex items-center justify-between border-b border-[#1e2638] pb-3">
                <div className="flex items-center gap-2">
                  <Workflow className="h-5 w-5 text-[#f59e0b]" />
                  <span className="font-display font-bold text-white">HiGHS MILP</span>
                </div>
                <span className="font-mono-hud text-[11px] text-[#f59e0b] bg-[#f59e0b]/10 px-2 py-0.5 rounded border border-[#f59e0b]/30">
                  100% Foresight Ceiling
                </span>
              </div>

              <div className="text-center py-2">
                <div className="font-mono-hud text-xs text-gray-400">THEORETICAL CEILING</div>
                <div className="font-display text-3xl font-bold text-[#f59e0b] mt-1">
                  ${results.milp.net_profit.toFixed(2)}
                </div>
              </div>

              <div className="space-y-2 font-mono-hud text-xs border-t border-[#1e2638] pt-3 text-gray-300">
                <div className="flex justify-between">
                  <span>Gross Spot Revenue:</span>
                  <span className="text-white font-bold">${results.milp.spot_revenue}</span>
                </div>
                <div className="flex justify-between">
                  <span>Reserve Revenue:</span>
                  <span className="text-[#c084fc] font-bold">${results.milp.reserve_revenue}</span>
                </div>
                <div className="flex justify-between">
                  <span>Rainflow Battery Wear:</span>
                  <span className="text-[#f59e0b] font-bold">-${results.milp.degradation_cost}</span>
                </div>
                <div className="flex justify-between">
                  <span>Full Cycles Run:</span>
                  <span className="text-white font-bold">{results.milp.total_cycles} EFC</span>
                </div>
              </div>
            </div>

          </div>

          {/* Verdict Banner */}
          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 text-center font-display text-sm text-gray-300">
            {results.sac.net_profit > results.user.net_profit ? (
              <span className="text-white">
                🤖 <strong className="text-[#c084fc]">SAC AI outperforms Human by +${(results.sac.net_profit - results.user.net_profit).toFixed(2)}</strong> due to superior rainflow wear mitigation and automated reserve revenue stacking!
              </span>
            ) : (
              <span className="text-[#10b981]">
                🎉 <strong>Outstanding intuition! You beat or matched the AI policy by +${(results.user.net_profit - results.sac.net_profit).toFixed(2)}!</strong>
              </span>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
