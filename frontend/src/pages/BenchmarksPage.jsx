import React, { useState, useEffect } from 'react';
import { 
  Cpu, 
  Workflow, 
  Award, 
  TrendingUp, 
  ShieldCheck, 
  AlertTriangle,
  RotateCcw,
  BarChart3
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  Legend 
} from 'recharts';
import { fetchBenchmarks } from '../lib/api';
import BackendState from '../components/BackendState';

export default function BenchmarksPage() {
  const [dayIdx, setDayIdx] = useState(10);
  const [benchmarkData, setBenchmarkData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    setBenchmarkData(null);
    fetchBenchmarks(dayIdx)
      .then((data) => {
        if (mounted) {
          setBenchmarkData(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => { mounted = false; };
  }, [dayIdx, retryCount]);

  // Format data for Recharts Bar Comparison
  const comparisonData = benchmarkData ? [
    {
      name: 'HiGHS MILP',
      netProfit: benchmarkData.milp?.net_profit || 0,
      spotRevenue: benchmarkData.milp?.spot_revenue || 0,
      reserveRevenue: benchmarkData.milp?.reserve_revenue || 0,
      degradationCost: -(benchmarkData.milp?.degradation_cost || 0),
    },
    ...(benchmarkData.sac_policy ? [{
      name: 'SAC Agent',
      netProfit: benchmarkData.sac_policy?.net_profit || 0,
      spotRevenue: benchmarkData.sac_policy?.spot_revenue || 0,
      reserveRevenue: benchmarkData.sac_policy?.reserve_revenue || 0,
      degradationCost: -(benchmarkData.sac_policy?.degradation_cost || 0),
    }] : []),
    {
      name: 'Dynamic ToU',
      netProfit: benchmarkData.heuristic_dynamic?.net_profit || 0,
      spotRevenue: benchmarkData.heuristic_dynamic?.spot_revenue || 0,
      reserveRevenue: benchmarkData.heuristic_dynamic?.reserve_revenue || 0,
      degradationCost: -(benchmarkData.heuristic_dynamic?.degradation_cost || 0),
    },
    {
      name: 'Fixed Window',
      netProfit: benchmarkData.heuristic_fixed?.net_profit || 0,
      spotRevenue: benchmarkData.heuristic_fixed?.spot_revenue || 0,
      reserveRevenue: benchmarkData.heuristic_fixed?.reserve_revenue || 0,
      degradationCost: -(benchmarkData.heuristic_fixed?.degradation_cost || 0),
    },
  ] : [];

  const sacCaptureRate = benchmarkData?.sac_policy?.capture_rate_pct;
  const heuristicCaptureRate = benchmarkData?.heuristic_dynamic?.capture_rate_pct;

  return (
    <div className="space-y-8 py-6">
      
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10">
            <Award className="h-5 w-5 text-[#f59e0b]" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">BENCHMARK TRIANGULATION MATRIX</h1>
            <p className="font-mono-hud text-xs text-gray-400">
              HiGHS MILP ceiling, available SAC checkpoint, and backend heuristic baselines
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

      <BackendState
        loading={loading}
        error={error}
        onRetry={() => setRetryCount((count) => count + 1)}
        label={`benchmark results for day ${dayIdx}`}
      />

      {benchmarkData ? (
      <>
      {/* KPI Capture Rate Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* MILP Theoretical Ceiling */}
        <div className="rounded-2xl border border-[#f59e0b]/40 bg-[#0d1117] p-5 space-y-2">
          <div className="flex justify-between font-mono-hud text-xs text-gray-400">
            <span>THEORETICAL CEILING</span>
            <span className="text-[#f59e0b] font-bold">100.0% CEILING</span>
          </div>
          <div className="font-display text-3xl font-bold text-[#f59e0b]">
            ${Number(benchmarkData?.milp?.net_profit || 0).toFixed(2)}
          </div>
          <p className="font-mono-hud text-[11px] text-gray-500">
            HiGHS Mixed-Integer Linear Program with 100% future price foresight
          </p>
        </div>

        {/* SAC Agent Performance */}
        <div className="rounded-2xl border border-[#8b5cf6]/50 bg-[#8b5cf6]/10 p-5 space-y-2 shadow-[0_0_25px_rgba(139,92,246,0.15)]">
          <div className="flex justify-between font-mono-hud text-xs">
            <span className="text-gray-400">SAC AGENT (AI)</span>
            <span className="text-[#10b981] font-bold">{sacCaptureRate == null ? 'NOT LOADED' : `${sacCaptureRate}% CAPTURE`}</span>
          </div>
          <div className="font-display text-3xl font-bold text-[#10b981]">
            {benchmarkData.sac_policy ? `$${Number(benchmarkData.sac_policy.net_profit).toFixed(2)}` : '—'}
          </div>
          <p className="font-mono-hud text-[11px] text-gray-400">
            {benchmarkData.sac_policy ? 'Loaded SAC checkpoint evaluated on this day.' : 'SAC checkpoint is not loaded; install CPU PyTorch and restart the backend to enable it.'}
          </p>
        </div>

        {/* Heuristic Rule Performance */}
        <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-5 space-y-2">
          <div className="flex justify-between font-mono-hud text-xs text-gray-400">
            <span>DYNAMIC HEURISTIC</span>
            <span className="text-gray-400 font-bold">{heuristicCaptureRate == null ? '—' : `${heuristicCaptureRate}% CAPTURE`}</span>
          </div>
          <div className="font-display text-3xl font-bold text-gray-300">
            ${Number(benchmarkData.heuristic_dynamic?.net_profit || 0).toFixed(2)}
          </div>
          <p className="font-mono-hud text-[11px] text-gray-500">
            Rolling 24-hour percentile threshold rule (P25 charge / P75 discharge)
          </p>
        </div>

      </div>

      {/* Main Comparative Bar Chart */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#1e2638] pb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#00f0ff]" />
            <h2 className="font-display text-base font-bold text-white">
              FINANCIAL BREAKDOWN ACROSS STRATEGIES ($)
            </h2>
          </div>
          <span className="font-mono-hud text-xs text-gray-400">Day {dayIdx} Simulation</span>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e2638" vertical={false} />
              <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#08090d', borderColor: '#1e2638', fontSize: 11 }} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
              <Bar dataKey="spotRevenue" fill="#00f0ff" name="Spot Arbitrage ($)" />
              <Bar dataKey="reserveRevenue" fill="#8b5cf6" name="Reserve Revenue ($)" />
              <Bar dataKey="degradationCost" fill="#f59e0b" name="Battery Wear Cost ($)" />
              <Bar dataKey="netProfit" fill="#10b981" name="Net Economic Profit ($)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Triangulation Explanation Card */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-4">
        <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
          <Workflow className="h-4 w-4 text-[#f59e0b]" />
          WHY BENCHMARK TRIANGULATION MATTERS
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans-clean text-gray-400 leading-relaxed">
          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 space-y-2">
            <span className="font-mono-hud font-bold text-[#f59e0b]">THE THEORETICAL CEILING</span>
            <p>
              The MILP is a perfect-foresight optimization reference for this day, not a deployable forecast-aware policy. Compare it with the heuristic strategies using the returned day-specific financial results.
            </p>
          </div>
          <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 space-y-2">
            <span className="font-mono-hud font-bold text-[#10b981]">THE DEEP RL ADVANTAGE</span>
            <p>
              The SAC comparison appears only when the checkpoint is actually loaded. Otherwise, this chart omits it rather than substituting an illustrative capture-rate estimate.
            </p>
          </div>
        </div>
      </div>
      </>
      ) : null}

    </div>
  );
}
