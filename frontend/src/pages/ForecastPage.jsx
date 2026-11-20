import React, { useState, useEffect } from 'react';
import { 
  LineChart as LineChartIcon, 
  TrendingUp, 
  Sun, 
  BrainCircuit, 
  Activity, 
  Calendar,
  Layers,
  Info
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
import { fetchForecast, fetchMarketDay } from '../lib/api';
import BackendState from '../components/BackendState';

export default function ForecastPage() {
  const [dayIdx, setDayIdx] = useState(100);
  const [forecastData, setForecastData] = useState(null);
  const [marketData, setMarketData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    setForecastData(null);
    setMarketData(null);
    Promise.all([fetchForecast(dayIdx), fetchMarketDay(dayIdx)])
      .then(([fc, mk]) => {
        if (mounted) {
          setForecastData(fc);
          setMarketData(mk);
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

  const priceForecastChart = (forecastData?.forecast || []).map((f) => ({
    hour: `${f.hour}h`,
    p10: f.spot_p10,
    p50: f.spot_p50,
    p90: f.spot_p90,
    solarP10: f.solar_p10,
    solarP50: f.solar_p50,
    solarP90: f.solar_p90,
  }));

  return (
    <div className="space-y-8 py-6">
      
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00f0ff]/40 bg-[#00f0ff]/10">
            <LineChartIcon className="h-5 w-5 text-[#00f0ff]" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">PROBABILISTIC QUANTILE FORECASTER</h1>
            <p className="font-mono-hud text-xs text-gray-400">
              Backend-generated market and solar quantiles · P10 / P50 / P90
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono-hud text-xs text-gray-400">SELECT DAY:</span>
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
        label={`forecast and market data for day ${dayIdx}`}
      />

      {forecastData && marketData ? (
      <>
      {/* Model Status Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#1e2638] bg-[#0d1117] p-4 font-mono-hud text-xs">
          <div className="text-gray-400 mb-1">INFERENCE SOURCE</div>
          <div className="text-base font-bold text-[#10b981] uppercase">
            {forecastData?.source?.replace(/_/g, ' ') || 'NEURAL PINBALL LOSS'}
          </div>
          <div className="text-[10px] text-gray-500 mt-1">
            {forecastData.source === 'neural_pinball_loss' ? 'Loaded GRU checkpoint · input_dim 6 · hidden 64' : 'Statistical quantile-spread fallback · no forecast checkpoint loaded'}
          </div>
        </div>

        <div className="rounded-xl border border-[#1e2638] bg-[#0d1117] p-4 font-mono-hud text-xs">
          <div className="text-gray-400 mb-1">FORECAST HORIZON</div>
          <div className="text-base font-bold text-[#00f0ff]">
            24 Steps / 6.00 Hours
          </div>
          <div className="text-[10px] text-gray-500 mt-1">15-minute rolling lookahead</div>
        </div>

        <div className="rounded-xl border border-[#1e2638] bg-[#0d1117] p-4 font-mono-hud text-xs">
          <div className="text-gray-400 mb-1">QUANTILES EVALUATED</div>
          <div className="text-base font-bold text-[#c084fc]">
            P10 (Floor) · P50 (Median) · P90 (Ceiling)
          </div>
          <div className="text-[10px] text-gray-500 mt-1">Downside & upside uncertainty bounds</div>
        </div>
      </div>

      {/* Main Charts: Spot Price Quantile Cone & Solar Quantile Cone */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Spot Price Quantile Cone */}
        <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1e2638] pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#00f0ff]" />
              <span className="font-display font-bold text-white text-sm">
                CAISO SPOT PRICE QUANTILE CONE ($/MWh)
              </span>
            </div>
            <span className="font-mono-hud text-xs text-gray-400">P10 - P50 - P90</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={priceForecastChart}>
                <defs>
                  <linearGradient id="quantileGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00f0ff" stopOpacity={0.35}/>
                    <stop offset="95%" stopColor="#00f0ff" stopOpacity={0.05}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2638" vertical={false} />
                <XAxis dataKey="hour" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#08090d', borderColor: '#1e2638', fontSize: 11 }} />
                <Area type="monotone" dataKey="p90" stroke="#00f0ff" strokeDasharray="3 3" fill="url(#quantileGrad)" name="P90 (Upside Surge)" />
                <Line type="monotone" dataKey="p50" stroke="#10b981" strokeWidth={2.5} dot={false} name="P50 (Median Forecast)" />
                <Area type="monotone" dataKey="p10" stroke="#f59e0b" strokeDasharray="3 3" fill="transparent" name="P10 (Downside Floor)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between font-mono-hud text-xs text-gray-400 bg-[#131722] p-3 rounded-xl">
            <span>P10: Downside Risk Guardrail</span>
            <span>P50: Base Trading Assumption</span>
            <span>P90: Peak Arbitrage Target</span>
          </div>
        </div>

        {/* Solar Generation Quantile Cone */}
        <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1e2638] pb-3">
            <div className="flex items-center gap-2">
              <Sun className="h-4 w-4 text-[#f59e0b]" />
              <span className="font-display font-bold text-white text-sm">
                SOLAR GENERATION QUANTILE CONE (MW)
              </span>
            </div>
            <span className="font-mono-hud text-xs text-gray-400">Irradiance Dispersion</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={priceForecastChart}>
                <defs>
                  <linearGradient id="solarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.05}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2638" vertical={false} />
                <XAxis dataKey="hour" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#08090d', borderColor: '#1e2638', fontSize: 11 }} />
                <Area type="monotone" dataKey="solarP90" stroke="#f59e0b" strokeDasharray="3 3" fill="url(#solarGrad)" name="P90 Solar (Clear Sky)" />
                <Line type="monotone" dataKey="solarP50" stroke="#f59e0b" strokeWidth={2.5} dot={false} name="P50 Solar (Median)" />
                <Area type="monotone" dataKey="solarP10" stroke="#64748b" strokeDasharray="3 3" fill="transparent" name="P10 Solar (Cloud Cover)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between font-mono-hud text-xs text-gray-400 bg-[#131722] p-3 rounded-xl">
            <span>P10: Severe Cloud Wall</span>
            <span>P50: Expected Solar Output</span>
            <span>P90: Peak Irradiance</span>
          </div>
        </div>

      </div>

      {/* Pinball Loss Mathematical Documentation */}
      <div className="rounded-2xl border border-[#1e2638] bg-[#0d1117] p-6 space-y-4">
        <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
          <BrainCircuit className="h-4 w-4 text-[#8b5cf6]" />
          MATHEMATICAL FOUNDATION: ASYMMETRIC PINBALL LOSS
        </h3>
        <p className="font-sans-clean text-xs sm:text-sm text-gray-400 leading-relaxed">
          Standard Mean Squared Error (MSE) only predicts the average price, which blinds the agent to extreme tail-risk price surges. 
          AMOGHA trains its temporal forecaster using the asymmetric Pinball Loss function:
        </p>

        <div className="rounded-xl border border-[#1e2638] bg-[#131722] p-4 font-mono-hud text-xs sm:text-sm text-center text-[#00f0ff]">
          L_q(y, ŷ) = max( q · (y - ŷ), (q - 1) · (y - ŷ) )
        </div>

        <p className="font-sans-clean text-xs text-gray-400 leading-relaxed">
          By optimizing for quantiles <strong className="text-white">q ∈ &#123;0.10, 0.50, 0.90&#125;</strong>, the model provides 
          mathematically calibrated risk bounds so the reinforcement learning policy can decide when to bid conservatively 
          or aggressively into evening peaker spikes.
        </p>
      </div>
      </>
      ) : null}

    </div>
  );
}
