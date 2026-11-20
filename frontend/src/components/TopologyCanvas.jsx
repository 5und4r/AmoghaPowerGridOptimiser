import React, { useRef, useEffect, useState } from 'react';
import { Sun, Battery, Zap, ShieldCheck, Thermometer, ArrowRight, Activity } from 'lucide-react';

export default function TopologyCanvas({
  telemetry = {
    spot_price: 45.2,
    reg_price: 12.5,
    solar_gen: 2.15,
    power_mw: 1.85, // positive = discharge to grid, negative = charge from grid/solar
    reserve_mw: 0.65,
    soc: 0.68,
    battery_temp_c: 29.4,
    ambient_temp_c: 31.0,
    hour: 14.5,
  },
  mode = 'SAC Policy (Active)',
  onNodeClick = null,
}) {
  const canvasRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);

  // Animated particle state
  const particlesRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;

    // Canvas sizing with high-DPI retina support
    const handleResize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    // Initialize particles if empty
    if (particlesRef.current.length === 0) {
      const p = [];
      // 30 particles for Solar -> Battery / Grid
      for (let i = 0; i < 40; i++) {
        p.push({
          type: 'solar',
          progress: Math.random(),
          speed: 0.005 + Math.random() * 0.008,
        });
      }
      // 50 particles for Battery <-> Grid
      for (let i = 0; i < 50; i++) {
        p.push({
          type: 'battery_grid',
          progress: Math.random(),
          speed: 0.006 + Math.random() * 0.009,
        });
      }
      particlesRef.current = p;
    }

    let t = 0;

    const render = () => {
      t += 0.03;
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      ctx.clearRect(0, 0, width, height);

      // Node coordinates
      const solarNode = { x: width * 0.18, y: height * 0.5 };
      const bessNode = { x: width * 0.50, y: height * 0.5 };
      const gridNode = { x: width * 0.82, y: height * 0.5 };

      // Power flow magnitude determines velocity and density
      const powerMw = telemetry.power_mw || 0;
      const solarGen = telemetry.solar_gen || 0;
      const isDischarging = powerMw > 0.05;
      const isCharging = powerMw < -0.05;

      // 1. Draw Transmission Lines / Busbars
      // Solar -> BESS Bus
      ctx.beginPath();
      ctx.moveTo(solarNode.x, solarNode.y);
      ctx.lineTo(bessNode.x, bessNode.y);
      ctx.strokeStyle = solarGen > 0.1 ? 'rgba(245, 158, 11, 0.4)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // BESS <-> Grid Bus
      ctx.beginPath();
      ctx.moveTo(bessNode.x, bessNode.y);
      ctx.lineTo(gridNode.x, gridNode.y);
      ctx.strokeStyle = isDischarging 
        ? 'rgba(16, 185, 129, 0.5)' 
        : isCharging 
        ? 'rgba(0, 240, 255, 0.5)' 
        : 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = isDischarging || isCharging ? 5 : 3;
      ctx.stroke();

      // Solar -> Grid Bypass Line (curved overhead arc)
      ctx.beginPath();
      ctx.moveTo(solarNode.x, solarNode.y - 25);
      ctx.quadraticCurveTo(bessNode.x, height * 0.15, gridNode.x, gridNode.y - 25);
      ctx.strokeStyle = solarGen > 0.5 ? 'rgba(245, 158, 11, 0.25)' : 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Animate Energy Flow Particles
      particlesRef.current.forEach((particle) => {
        if (particle.type === 'solar') {
          if (solarGen > 0.05) {
            particle.progress = (particle.progress + particle.speed * (solarGen / 2.5 + 0.3)) % 1;
            const px = solarNode.x + (bessNode.x - solarNode.x) * particle.progress;
            const py = solarNode.y + (bessNode.y - solarNode.y) * particle.progress;

            ctx.beginPath();
            ctx.arc(px, py, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = '#f59e0b';
            ctx.shadowColor = '#f59e0b';
            ctx.shadowBlur = 8;
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        } else if (particle.type === 'battery_grid') {
          const activeFlow = Math.abs(powerMw);
          if (activeFlow > 0.05) {
            const speedFactor = (activeFlow / 2.5) * 1.5 + 0.4;
            if (isDischarging) {
              // BESS -> Grid
              particle.progress = (particle.progress + particle.speed * speedFactor) % 1;
              const px = bessNode.x + (gridNode.x - bessNode.x) * particle.progress;
              const py = bessNode.y + (gridNode.y - bessNode.y) * particle.progress;

              ctx.beginPath();
              ctx.arc(px, py, 3.2, 0, Math.PI * 2);
              ctx.fillStyle = '#10b981';
              ctx.shadowColor = '#10b981';
              ctx.shadowBlur = 10;
              ctx.fill();
              ctx.shadowBlur = 0;
            } else if (isCharging) {
              // Grid -> BESS
              particle.progress = (particle.progress - particle.speed * speedFactor + 1) % 1;
              const px = bessNode.x + (gridNode.x - bessNode.x) * particle.progress;
              const py = bessNode.y + (gridNode.y - bessNode.y) * particle.progress;

              ctx.beginPath();
              ctx.arc(px, py, 3.0, 0, Math.PI * 2);
              ctx.fillStyle = '#00f0ff';
              ctx.shadowColor = '#00f0ff';
              ctx.shadowBlur = 10;
              ctx.fill();
              ctx.shadowBlur = 0;
            }
          }
        }
      });

      // 3. Render Node Rings & Pulses
      // Solar Pulse
      if (solarGen > 0.1) {
        const pulseR = 45 + Math.sin(t * 2) * 6;
        ctx.beginPath();
        ctx.arc(solarNode.x, solarNode.y, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Grid Pulse on Profitable Discharge
      if (isDischarging) {
        const pulseR = 50 + Math.sin(t * 3) * 8;
        ctx.beginPath();
        ctx.arc(gridNode.x, gridNode.y, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [telemetry]);

  const socPercent = Math.round((telemetry.soc || 0.5) * 100);
  const powerMw = telemetry.power_mw || 0;
  const isDischarging = powerMw > 0.05;
  const isCharging = powerMw < -0.05;

  return (
    <div className="relative w-full rounded-2xl border border-[#1e2638] bg-[#08090d] p-4 shadow-[0_0_30px_rgba(0,0,0,0.5)] overflow-hidden">
      {/* Top Header / Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2638] pb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#00f0ff]" />
          <span className="font-display text-sm font-bold tracking-wider text-white">POWER-FLOW TOPOLOGY CANVAS</span>
          <span className="rounded bg-[#00f0ff]/10 px-2 py-0.5 font-mono-hud text-[11px] font-semibold text-[#00f0ff] border border-[#00f0ff]/30">
            {mode}
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono-hud text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-gray-400">DISPATCH:</span>
            <span className={`font-bold ${
              isDischarging 
                ? 'text-[#10b981]' 
                : isCharging 
                ? 'text-[#00f0ff]' 
                : 'text-gray-400'
            }`}>
              {isDischarging ? `+${powerMw.toFixed(2)} MW (SELL)` : isCharging ? `${powerMw.toFixed(2)} MW (BUY)` : '0.00 MW (IDLE)'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 border-l border-[#1e2638] pl-4">
            <span className="text-gray-400">RESERVE:</span>
            <span className="font-bold text-[#8b5cf6]">{Number(telemetry.reserve_mw || 0).toFixed(2)} MW</span>
          </div>
          <div className="flex items-center gap-1.5 border-l border-[#1e2638] pl-4">
            <span className="text-gray-400">HOUR:</span>
            <span className="font-bold text-white">{Number(telemetry.hour || 0).toFixed(2)}h</span>
          </div>
        </div>
      </div>

      {/* Main Interactive Canvas Area */}
      <div className="relative h-[280px] w-full">
        <canvas ref={canvasRef} className="h-full w-full" />

        {/* Node Overlay: 1. Solar Farm (Left) */}
        <div 
          onClick={() => setSelectedNode('solar')}
          className="absolute left-[8%] top-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group transition-transform hover:scale-105"
        >
          <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-[#f59e0b]/40 bg-[#131722]/90 backdrop-blur shadow-[0_0_20px_rgba(245,158,11,0.2)] group-hover:border-[#f59e0b] group-hover:shadow-[0_0_30px_rgba(245,158,11,0.4)]">
            <Sun className="h-9 w-9 text-[#f59e0b] transition-transform group-hover:rotate-45" />
            <div className="absolute -bottom-2 rounded bg-[#f59e0b] px-1.5 py-0.2 font-mono-hud text-[9px] font-bold text-black uppercase">
              SOLAR PV
            </div>
          </div>
          <div className="mt-3 text-center">
            <div className="font-mono-hud text-xs font-bold text-white">{Number(telemetry.solar_gen || 0).toFixed(2)} MW</div>
            <div className="font-mono-hud text-[10px] text-gray-400">NSRDB Irradiance</div>
          </div>
        </div>

        {/* Node Overlay: 2. BESS Digital Twin (Center) */}
        <div 
          onClick={() => setSelectedNode('bess')}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group transition-transform hover:scale-105"
        >
          <div className={`relative flex h-24 w-28 flex-col items-center justify-between rounded-2xl border bg-[#0d1117]/95 p-2 backdrop-blur shadow-2xl transition-all ${
            isDischarging 
              ? 'border-[#10b981] shadow-[0_0_30px_rgba(16,185,129,0.3)]' 
              : isCharging 
              ? 'border-[#00f0ff] shadow-[0_0_30px_rgba(0,240,255,0.3)]' 
              : 'border-[#1e2638] shadow-[0_0_20px_rgba(0,0,0,0.4)]'
          }`}>
            <div className="flex w-full items-center justify-between font-mono-hud text-[9px] text-gray-400">
              <span>BESS 10 MWh</span>
              <span className={isDischarging ? 'text-[#10b981]' : isCharging ? 'text-[#00f0ff]' : 'text-gray-400'}>
                {isDischarging ? 'DISCHARGING' : isCharging ? 'CHARGING' : 'HOLD'}
              </span>
            </div>

            {/* Cross-sectional State of Charge Fill Gauge */}
            <div className="relative h-9 w-full rounded-md border border-[#1e2638] bg-[#08090d] overflow-hidden">
              <div 
                className={`h-full transition-all duration-300 ${
                  isDischarging ? 'bg-[#10b981]' : isCharging ? 'bg-[#00f0ff]' : 'bg-[#8b5cf6]'
                }`}
                style={{ width: `${socPercent}%` }}
              />
              <div className="absolute inset-0 flex items-center justify-center font-mono-hud text-xs font-bold text-white drop-shadow">
                SoC: {socPercent}%
              </div>
            </div>

            <div className="flex w-full items-center justify-between font-mono-hud text-[10px]">
              <span className="flex items-center gap-1 text-[#f59e0b]">
                <Thermometer className="h-3 w-3" />
                {Number(telemetry.battery_temp_c || 25).toFixed(1)}°C
              </span>
              <span className="text-gray-400">η=88%</span>
            </div>
          </div>
          <div className="mt-2 text-center">
            <div className="font-mono-hud text-xs font-bold text-white">LiFePO4 Core</div>
            <div className="font-mono-hud text-[10px] text-gray-400">Rainflow ASTM E1049</div>
          </div>
        </div>

        {/* Node Overlay: 3. Grid Substation (Right) */}
        <div 
          onClick={() => setSelectedNode('grid')}
          className="absolute right-[8%] top-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group transition-transform hover:scale-105"
        >
          <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-[#00f0ff]/40 bg-[#131722]/90 backdrop-blur shadow-[0_0_20px_rgba(0,240,255,0.2)] group-hover:border-[#00f0ff] group-hover:shadow-[0_0_30px_rgba(0,240,255,0.4)]">
            <Zap className="h-9 w-9 text-[#00f0ff] transition-transform group-hover:scale-110" />
            <div className="absolute -bottom-2 rounded bg-[#00f0ff] px-1.5 py-0.2 font-mono-hud text-[9px] font-bold text-black uppercase">
              CAISO GRID
            </div>
          </div>
          <div className="mt-3 text-center">
            <div className="font-mono-hud text-xs font-bold text-white">${Number(telemetry.spot_price || 0).toFixed(2)}/MWh</div>
            <div className="font-mono-hud text-[10px] text-gray-400">Day-Ahead LMP</div>
          </div>
        </div>
      </div>

      {/* Node Diagnostic Inspector Card (when node clicked) */}
      {selectedNode && (
        <div className="mt-3 rounded-xl border border-[#1e2638] bg-[#0d1117] p-3 text-xs font-mono-hud">
          <div className="flex items-center justify-between border-b border-[#1e2638] pb-1.5 mb-2">
            <span className="font-bold text-[#00f0ff] uppercase tracking-wider">
              {selectedNode === 'solar' ? 'Solar Generation Telemetry' : selectedNode === 'bess' ? 'BESS Physical Core Diagnostics' : 'CAISO Wholesale Market Feeds'}
            </span>
            <button 
              onClick={() => setSelectedNode(null)}
              className="text-gray-400 hover:text-white px-1"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-gray-300">
            {selectedNode === 'solar' && (
              <>
                <div>Irradiance Output: <span className="text-white font-bold">{telemetry.solar_gen} MW</span></div>
                <div>Ambient Temp: <span className="text-white font-bold">{telemetry.ambient_temp_c}°C</span></div>
                <div>Bypass Direct Export: <span className="text-white font-bold">0.45 MW</span></div>
                <div>Array Health: <span className="text-[#10b981] font-bold">99.8% Nominal</span></div>
              </>
            )}
            {selectedNode === 'bess' && (
              <>
                <div>Capacity: <span className="text-white font-bold">10.0 MWh</span></div>
                <div>Throughput Power: <span className="text-white font-bold">{telemetry.power_mw} MW</span></div>
                <div>Cell Temperature: <span className="text-[#f59e0b] font-bold">{telemetry.battery_temp_c}°C</span></div>
                <div>HVAC COP: <span className="text-[#00f0ff] font-bold">3.20 Active</span></div>
              </>
            )}
            {selectedNode === 'grid' && (
              <>
                <div>LMP Spot Price: <span className="text-[#10b981] font-bold">${telemetry.spot_price}/MWh</span></div>
                <div>Regulation Price: <span className="text-[#8b5cf6] font-bold">${telemetry.reg_price}/MWh</span></div>
                <div>Interconnection Capacity: <span className="text-white font-bold">2.50 MW Max</span></div>
                <div>Frequency Response: <span className="text-[#00f0ff] font-bold">60.00 Hz Locked</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
