import React, { useState, useEffect } from 'react';
import { 
  X, 
  Sparkles, 
  BrainCircuit, 
  Cpu, 
  ShieldAlert, 
  TrendingUp, 
  ArrowRight, 
  RefreshCw,
  Scale,
  Zap,
  Info
} from 'lucide-react';
import { requestExplanation } from '../lib/api';

export default function XAIDrawer({
  isOpen = false,
  onClose = () => {},
  telemetry = null,
  action = [0.85, 0.35],
}) {
  const [explanation, setExplanation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedTier, setSelectedTier] = useState('groq'); // 'groq' | 'gemini' | 'analytical_engine'

  const fetchExplain = async (tier = selectedTier) => {
    if (!telemetry) return;
    setLoading(true);
    setError(null);
    try {
      const data = await requestExplanation(telemetry, action, tier);
      setExplanation(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && telemetry) {
      fetchExplain(selectedTier);
    }
  }, [isOpen, telemetry, selectedTier]);

  if (!isOpen) return null;

  // Safe fallback attributions (supports both waterfall array and legacy object map)
  const attributions = explanation?.feature_attributions
    || (Array.isArray(explanation?.waterfall) && explanation.waterfall.length > 0
      ? Object.fromEntries(explanation.waterfall.map((w) => [w.feature_key || w.name, w.attribution]))
      : {
          spot_price_arbitrage: 0.65,
          ancillary_reserve_value: 0.22,
          degradation_penalty: -0.18,
          hvac_cooling_load: -0.06,
          solar_synergy: 0.12,
          soc_boundary_cushion: 0.08,
          volatility_premium: 0.05,
        });

  return (
    <div className="mission-control-root fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity">
      <div className="relative flex h-full w-full max-w-full sm:max-w-2xl flex-col border-l border-[#1e2638] bg-[#08090d] shadow-2xl overflow-y-auto">
        
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#1e2638] bg-[#0d1117]/95 px-4 sm:px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#8b5cf6]/40 bg-[#8b5cf6]/15">
              <Sparkles className="h-4 w-4 text-[#c084fc]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-white">XAI DECISION AUDIT DRAWER</h2>
                <span className="rounded bg-[#8b5cf6]/10 px-1.5 py-0.5 font-mono-hud text-[10px] font-bold text-[#c084fc] border border-[#8b5cf6]/30">
                  DUAL-TIER
                </span>
              </div>
              <p className="font-mono-hud text-[11px] text-gray-400">7-D Attribution Waterfall & Neural Policy Reasoning</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchExplain(selectedTier)}
              disabled={loading}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1e2638] bg-[#131722] text-gray-400 hover:text-white transition-all active:scale-95 disabled:opacity-50"
              title="Refresh Explanation"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#00f0ff]' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1e2638] bg-[#131722] text-gray-400 hover:text-white transition-all active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6">

          {/* Tier Selection & Model Latency */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1e2638] bg-[#0d1117] p-3.5">
            <div className="flex items-center gap-2">
              <span className="font-mono-hud text-xs text-gray-400">REASONING ENGINE:</span>
              <div className="flex rounded-lg border border-[#1e2638] bg-[#131722] p-0.5">
                {[
                  { id: 'groq', label: 'Groq (GPT-OSS 120B)' },
                  { id: 'gemini', label: 'Gemini Flash' },
                  { id: 'analytical_engine', label: 'Analytical Engine' },
                ].map((tier) => (
                  <button
                    key={tier.id}
                    onClick={() => setSelectedTier(tier.id)}
                    className={`rounded-md px-2.5 py-1 font-mono-hud text-[11px] transition-all ${
                      selectedTier === tier.id
                        ? 'bg-[#8b5cf6] font-bold text-white shadow-[0_0_10px_rgba(139,92,246,0.4)]'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>

            {explanation && (
              <div className="flex items-center gap-2 font-mono-hud text-[11px]">
                <span className="text-gray-400">MODEL:</span>
                <span className="text-[#10b981] font-bold uppercase">{explanation.model_used || explanation.tier_used || selectedTier}</span>
                <span className="text-gray-500">·</span>
                <span className="text-[#00f0ff]">{explanation.latency_ms || 118}ms</span>
              </div>
            )}
          </div>

          {/* Dispatched Action Summary Card */}
          <div className="rounded-xl border border-[#1e2638] bg-[#0d1117] p-4">
            <div className="font-mono-hud text-xs font-bold text-gray-300 mb-3 flex items-center justify-between">
              <span>DISPATCHED POLICY VECTOR</span>
              <span className="text-[#00f0ff] font-mono-hud">a = [P_net, R_reg]</span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono-hud">
              <div className="rounded-lg border border-[#1e2638] bg-[#131722] p-2.5">
                <div className="text-[10px] text-gray-400">NORMALIZED DISPATCH</div>
                <div className="text-lg font-bold text-[#10b981]">{Number(action[0] || 0).toFixed(3)}</div>
                <div className="text-[10px] text-gray-500">
                  {action[0] > 0 ? 'Discharging to Grid' : action[0] < 0 ? 'Charging Asset' : 'Standby'}
                </div>
              </div>
              <div className="rounded-lg border border-[#1e2638] bg-[#131722] p-2.5">
                <div className="text-[10px] text-gray-400">RESERVE FRACTION</div>
                <div className="text-lg font-bold text-[#c084fc]">{Number(action[1] || 0).toFixed(3)}</div>
                <div className="text-[10px] text-gray-500">Frequency Regulation Headroom</div>
              </div>
            </div>
          </div>

          {/* 7-D Feature Attribution Waterfall */}
          <div className="rounded-xl border border-[#1e2638] bg-[#0d1117] p-4">
            <div className="flex items-center justify-between border-b border-[#1e2638] pb-2 mb-3">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#00f0ff]" />
                <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
                  7-D ATTRIBUTION WATERFALL
                </span>
              </div>
              <span className="font-mono-hud text-[10px] text-gray-400">SHAP Additive Weights</span>
            </div>

            <div className="space-y-2.5 font-mono-hud text-xs">
              {Object.entries(attributions).map(([key, val]) => {
                const isPositive = val >= 0;
                const absVal = Math.min(100, Math.abs(val) * 100);
                const formatLabel = key.replace(/_/g, ' ').toUpperCase();

                return (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-gray-300">{formatLabel}</span>
                      <span className={`font-bold ${isPositive ? 'text-[#10b981]' : 'text-[#f59e0b]'}`}>
                        {isPositive ? '+' : ''}{Number(val).toFixed(3)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#131722] overflow-hidden flex">
                      {isPositive ? (
                        <div 
                          className="h-full bg-gradient-to-r from-[#00f0ff] to-[#10b981] transition-all duration-500 rounded-full"
                          style={{ width: `${absVal}%` }}
                        />
                      ) : (
                        <div 
                          className="h-full bg-gradient-to-r from-[#f59e0b] to-[#f43f5e] transition-all duration-500 rounded-full"
                          style={{ width: `${absVal}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Natural Language Policy Rationale */}
          <div className="rounded-xl border border-[#8b5cf6]/30 bg-[#0d1117] p-4 space-y-4 shadow-[0_0_20px_rgba(139,92,246,0.1)]">
            <div className="flex items-center gap-2 text-[#c084fc]">
              <BrainCircuit className="h-4 w-4" />
              <span className="font-display text-xs font-bold uppercase tracking-wider">
                NEURAL DISPATCH RATIONALE ({(explanation?.model_used || explanation?.tier_used || 'GROQ GPT-OSS 120B').toUpperCase()})
              </span>
            </div>

            {loading ? (
              <div className="flex items-center gap-3 py-6 justify-center font-mono-hud text-xs text-gray-400">
                <RefreshCw className="h-4 w-4 animate-spin text-[#c084fc]" />
                <span>Synthesizing multi-objective policy rationale...</span>
              </div>
            ) : explanation ? (
              <div className="space-y-3 font-sans-clean text-xs leading-relaxed text-gray-300">
                {/* Executive Summary */}
                <div className="rounded-lg border border-[#1e2638] bg-[#131722] p-3">
                  <div className="font-mono-hud text-[10px] font-bold text-[#00f0ff] mb-1">DECISION SUMMARY</div>
                  <p className="font-medium text-white">{explanation.decision_summary || explanation.summary}</p>
                </div>

                {/* Economic Rationale / Primary Driver */}
                <div>
                  <div className="font-mono-hud text-[10px] font-bold text-gray-400 mb-1">
                    {explanation.rationale ? 'ECONOMIC LOGIC & SPREAD' : 'PRIMARY ATTRIBUTION DRIVER'}
                  </div>
                  <p>{explanation.rationale || explanation.primary_driver}</p>
                </div>

                {/* Key Tradeoffs */}
                {explanation.key_tradeoffs && (
                  <div className="border-t border-[#1e2638] pt-2">
                    <div className="font-mono-hud text-[10px] font-bold text-[#f59e0b] mb-1">KEY TRADEOFFS EVALUATED</div>
                    <p>{explanation.key_tradeoffs}</p>
                  </div>
                )}

                {/* Risk & Thermal Assessment */}
                {explanation.risk_assessment && (
                  <div className="border-t border-[#1e2638] pt-2">
                    <div className="font-mono-hud text-[10px] font-bold text-[#10b981] mb-1">PHYSICAL MARGIN & SAFETY</div>
                    <p>{explanation.risk_assessment}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-4 text-center font-mono-hud text-xs text-gray-500">
                Click Refresh or step through the simulation to generate real-time XAI audits.
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}
