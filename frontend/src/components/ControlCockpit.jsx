import React from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  SkipBack, 
  SkipForward, 
  Zap, 
  Sliders, 
  Calendar,
  Gauge
} from 'lucide-react';

export default function ControlCockpit({
  isPlaying = false,
  onTogglePlay = () => {},
  currentStep = 0,
  onSeek = () => {},
  speed = 10,
  onChangeSpeed = () => {},
  dayIdx = 100,
  onChangeDay = () => {},
  mode = 'sac',
  onChangeMode = () => {},
  onReset = () => {},
}) {
  const speeds = [1, 5, 20, 60];
  const modes = [
    { id: 'sac', label: 'SAC Agent (Deep RL)' },
    { id: 'milp', label: 'HiGHS MILP (Optimal Ceiling)' },
    { id: 'heuristic_dynamic', label: 'Dynamic ToU Heuristic' },
    { id: 'heuristic_fixed', label: 'Fixed Window Heuristic' },
  ];

  const presets = [
    { day: 100, label: 'Spring Duck Curve' },
    { day: 210, label: 'Summer Heatwave' },
    { day: 35, label: 'Negative Midday LMP' },
    { day: 320, label: 'Winter Choke' },
  ];

  const currentHour = (currentStep * 0.25).toFixed(2);
  const hourInt = Math.floor(currentStep * 0.25);
  const minInt = (currentStep % 4) * 15;
  const timeFormatted = `${String(hourInt).padStart(2, '0')}:${String(minInt).padStart(2, '0')}`;

  return (
    <div className="w-full rounded-2xl border border-[#1e2638] bg-[#0d1117] p-4 shadow-[0_0_30px_rgba(0,0,0,0.5)]">
      {/* Top Bar: Day Selector & Preset Badges & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2638] pb-3">
        {/* Day Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-[#1e2638] bg-[#131722] px-2.5 py-1 font-mono-hud text-xs text-gray-300">
            <Calendar className="h-3.5 w-3.5 text-[#00f0ff]" />
            <span>DAY:</span>
            <input
              type="number"
              min="0"
              max="364"
              value={dayIdx}
              onChange={(e) => onChangeDay(Math.max(0, Math.min(364, parseInt(e.target.value) || 0)))}
              className="w-14 rounded bg-[#08090d] px-1.5 py-0.5 text-center font-bold text-white border border-[#1e2638] focus:border-[#00f0ff] focus:outline-none"
            />
            <span className="text-gray-500">/ 364</span>
          </div>

          {/* Quick Presets */}
          <div className="hidden sm:flex items-center gap-1">
            {presets.map((p) => (
              <button
                key={p.day}
                onClick={() => onChangeDay(p.day)}
                className={`rounded px-2 py-1 font-mono-hud text-[11px] transition-all ${
                  dayIdx === p.day
                    ? 'bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/40'
                    : 'bg-[#131722] text-gray-400 hover:text-white border border-[#1e2638]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Algorithm Policy Mode */}
        <div className="flex items-center gap-2">
          <span className="font-mono-hud text-xs text-gray-400">ENGINE:</span>
          <select
            value={mode}
            onChange={(e) => onChangeMode(e.target.value)}
            className="rounded-lg border border-[#1e2638] bg-[#131722] px-2.5 py-1 font-display text-xs font-semibold text-white focus:border-[#00f0ff] focus:outline-none"
          >
            {modes.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#0d1117]">
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Middle Bar: Interactive Timeline Scrubber */}
      <div className="my-4">
        <div className="mb-1 flex items-center justify-between font-mono-hud text-xs">
          <div className="flex items-center gap-2">
            <span className="text-gray-400">PLAYHEAD:</span>
            <span className="text-sm font-bold text-[#00f0ff]">{timeFormatted}</span>
            <span className="text-gray-500">({currentHour}h)</span>
          </div>
          <div className="text-gray-400">
            INTERVAL <span className="font-bold text-white">{currentStep + 1}</span> OF 96
          </div>
        </div>

        {/* 96-interval timeline slider */}
        <div className="relative flex items-center">
          <input
            type="range"
            min="0"
            max="95"
            value={currentStep}
            onChange={(e) => onSeek(parseInt(e.target.value))}
            className="h-2.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1e2638] accent-[#00f0ff] transition-all hover:bg-[#2a364f]"
          />
        </div>

        {/* Timeline tick labels */}
        <div className="mt-1 flex justify-between font-mono-hud text-[10px] text-gray-500">
          <span>00:00 (Night)</span>
          <span>06:00 (Sunrise)</span>
          <span>12:00 (Solar Peak)</span>
          <span>18:00 (Evening Peak)</span>
          <span>23:45</span>
        </div>
      </div>

      {/* Bottom Controls: Playback buttons & Speed toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {/* Playback Transport Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={onReset}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#1e2638] bg-[#131722] text-gray-400 hover:text-white hover:border-gray-500 transition-all active:scale-95"
            title="Reset to Interval 0"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            onClick={() => onSeek(Math.max(0, currentStep - 1))}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#1e2638] bg-[#131722] text-gray-400 hover:text-white hover:border-gray-500 transition-all active:scale-95"
            title="Step Back (15 min)"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            onClick={onTogglePlay}
            className={`flex h-10 w-24 items-center justify-center gap-2 rounded-xl font-display text-xs font-bold transition-all active:scale-95 shadow-lg ${
              isPlaying
                ? 'border border-[#f59e0b] bg-[#f59e0b]/20 text-[#f59e0b] shadow-[0_0_20px_rgba(245,158,11,0.3)]'
                : 'border border-[#00f0ff] bg-[#00f0ff]/20 text-[#00f0ff] shadow-[0_0_20px_rgba(0,240,255,0.3)]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-4 w-4" />
                <span>PAUSE</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>PLAY</span>
              </>
            )}
          </button>

          <button
            onClick={() => onSeek(Math.min(95, currentStep + 1))}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#1e2638] bg-[#131722] text-gray-400 hover:text-white hover:border-gray-500 transition-all active:scale-95"
            title="Step Forward (15 min)"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        {/* Speed Multiplier Toggles */}
        <div className="flex items-center gap-1.5 rounded-lg border border-[#1e2638] bg-[#131722] p-1">
          <span className="flex items-center gap-1 px-2 font-mono-hud text-xs text-gray-400">
            <Gauge className="h-3.5 w-3.5 text-[#00f0ff]" />
            SPEED:
          </span>
          {speeds.map((s) => (
            <button
              key={s}
              onClick={() => onChangeSpeed(s)}
              className={`rounded px-2.5 py-1 font-mono-hud text-xs font-bold transition-all ${
                speed === s
                  ? 'bg-[#00f0ff] text-black shadow-[0_0_10px_rgba(0,240,255,0.4)]'
                  : 'text-gray-400 hover:text-white hover:bg-[#1e2638]'
              }`}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
