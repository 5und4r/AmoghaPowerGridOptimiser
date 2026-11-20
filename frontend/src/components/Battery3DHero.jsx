import React, { useRef, useState, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, Text, MeshDistortMaterial } from '@react-three/drei';
import * as THREE from 'three';

// Individual Lithium-Ion Cell Rack with pulsing glow
function BatteryRack({ position, index, chargeState, activeHover }) {
  const meshRef = useRef();
  const glowRef = useRef();

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.getElapsedTime();
    // Subtle internal energy oscillation
    const pulse = Math.sin(t * 3 + index * 0.4) * 0.15 + 0.85;
    if (glowRef.current) {
      glowRef.current.intensity = pulse * (chargeState === 'charging' ? 2.0 : chargeState === 'discharging' ? 2.5 : 1.2);
    }
  });

  const cellColor = useMemo(() => {
    if (chargeState === 'charging') return '#10b981'; // Emerald charging
    if (chargeState === 'discharging') return '#00f0ff'; // Cyan high-power discharge
    return '#8b5cf6'; // Standby neural violet
  }, [chargeState]);

  return (
    <group position={position}>
      {/* Rack Enclosure Frame */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.38, 1.4, 0.55]} />
        <meshStandardMaterial 
          color="#131722" 
          metalness={0.8} 
          roughness={0.25}
          wireframe={false}
        />
      </mesh>

      {/* Internal Glowing Prismatic Lithium Cells */}
      <mesh ref={meshRef} position={[0, 0, 0.02]}>
        <boxGeometry args={[0.32, 1.25, 0.45]} />
        <meshStandardMaterial 
          color={cellColor} 
          emissive={cellColor} 
          emissiveIntensity={0.6}
          roughness={0.3}
          metalness={0.5}
        />
      </mesh>

      {/* Rack Status LED strip */}
      <mesh position={[0, 0.65, 0.28]}>
        <boxGeometry args={[0.3, 0.04, 0.02]} />
        <meshBasicMaterial color={cellColor} />
      </mesh>

      {/* Ambient Rack Light */}
      <pointLight ref={glowRef} color={cellColor} distance={1.2} intensity={1.5} />
    </group>
  );
}

// Industrial Container Chassis with Inverter & Top HVAC Chiller
function IndustrialContainer({ chargeState, isWireframe }) {
  const containerRef = useRef();
  const fanRef = useRef();

  useFrame((state, delta) => {
    // Gentle floating yaw
    if (containerRef.current) {
      containerRef.current.rotation.y += delta * 0.15;
    }
    // HVAC cooling fan rotation
    if (fanRef.current) {
      fanRef.current.rotation.z += delta * 12;
    }
  });

  return (
    <group ref={containerRef}>
      {/* Outer Main Container Body (Semi-transparent / Metallic Industrial) */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[4.8, 1.9, 1.6]} />
        <meshStandardMaterial 
          color="#0d1117" 
          metalness={0.9} 
          roughness={0.2}
          transparent={true}
          opacity={0.35}
          wireframe={isWireframe}
        />
      </mesh>

      {/* Container Framing Edges (Neon HUD Highlight) */}
      <lineSegments>
        <edgesGeometry args={[new THREE.BoxGeometry(4.82, 1.92, 1.62)]} />
        <lineBasicMaterial color={chargeState === 'discharging' ? '#00f0ff' : '#10b981'} linewidth={2} />
      </lineSegments>

      {/* 8 Prismatic Battery Cell Racks arranged along the container interior */}
      {Array.from({ length: 8 }).map((_, i) => {
        const x = -1.75 + i * 0.5;
        return (
          <BatteryRack 
            key={i} 
            index={i} 
            position={[x, -0.05, 0]} 
            chargeState={chargeState} 
          />
        );
      })}

      {/* High-Voltage Inverter & Power Conversion Unit (PCU) at right end */}
      <group position={[2.0, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.55, 1.6, 1.3]} />
          <meshStandardMaterial color="#1f293d" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* Inverter Heat Sink Fins */}
        {[-0.5, -0.2, 0.1, 0.4].map((y, idx) => (
          <mesh key={idx} position={[0.29, y, 0]}>
            <boxGeometry args={[0.04, 0.1, 1.1]} />
            <meshStandardMaterial color="#374151" metalness={0.9} />
          </mesh>
        ))}
        {/* Inverter Status Display */}
        <mesh position={[0.28, 0.5, 0]}>
          <planeGeometry args={[0.3, 0.2]} />
          <meshBasicMaterial color="#00f0ff" />
        </mesh>
      </group>

      {/* Roof HVAC Chiller & Thermal Management Unit */}
      <group position={[0, 1.15, 0]}>
        <mesh>
          <boxGeometry args={[2.8, 0.35, 1.2]} />
          <meshStandardMaterial color="#151d2a" metalness={0.7} roughness={0.4} />
        </mesh>
        {/* Chiller Fan Grille */}
        <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 0.05, 32]} />
          <meshStandardMaterial color="#2d3748" metalness={0.8} />
        </mesh>
        {/* Spinning Cooling Fan */}
        <group ref={fanRef} position={[0, 0.23, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((angle, idx) => (
            <mesh key={idx} rotation={[0, 0, angle]}>
              <boxGeometry args={[0.1, 0.75, 0.02]} />
              <meshBasicMaterial color="#00f0ff" />
            </mesh>
          ))}
        </group>
      </group>

      {/* High-Voltage Busbar running along the roof */}
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 4.2, 16]} rotation={[0, 0, Math.PI / 2]} />
        <meshStandardMaterial 
          color="#f59e0b" 
          emissive="#f59e0b" 
          emissiveIntensity={0.8} 
        />
      </mesh>
    </group>
  );
}

// Particle Energy Field surrounding the BESS
function EnergyField({ chargeState }) {
  const count = 75;
  const pointsRef = useRef();

  const [positions, colors] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const colorCharge = new THREE.Color(chargeState === 'charging' ? '#10b981' : chargeState === 'discharging' ? '#00f0ff' : '#8b5cf6');

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 7.0;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 3.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 4.0;

      col[i * 3] = colorCharge.r;
      col[i * 3 + 1] = colorCharge.g;
      col[i * 3 + 2] = colorCharge.b;
    }
    return [pos, col];
  }, [chargeState]);

  useFrame((state, delta) => {
    if (!pointsRef.current) return;
    const positions = pointsRef.current.geometry.attributes.position.array;
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 1] += delta * 0.4;
      if (positions[i * 3 + 1] > 2.0) {
        positions[i * 3 + 1] = -1.8;
      }
    }
    pointsRef.current.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute 
          attach="attributes-position" 
          count={count} 
          array={positions} 
          itemSize={3} 
        />
        <bufferAttribute 
          attach="attributes-color" 
          count={count} 
          array={colors} 
          itemSize={3} 
        />
      </bufferGeometry>
      <pointsMaterial 
        size={0.08} 
        vertexColors 
        transparent 
        opacity={0.8} 
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

export default function Battery3DHero() {
  const [chargeState, setChargeState] = useState('charging'); // 'charging' | 'discharging' | 'standby'
  const [wireframe, setWireframe] = useState(false);
  const [soc, setSoc] = useState(78);

  return (
    <div className="relative h-[480px] w-full rounded-2xl border border-[#1e2638] bg-gradient-to-b from-[#08090d] via-[#0d1117] to-[#08090d] overflow-hidden shadow-[0_0_50px_rgba(0,240,255,0.08)]">
      {/* HUD Telemetry Overlay (Aerospace Aesthetic) */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-1.5 pointer-events-none">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-[#10b981] animate-ping" />
          <span className="font-mono-hud text-xs font-bold text-white tracking-widest">DIGITAL TWIN CONTAINER · SIM_ID: #BESS-10MWH</span>
        </div>
        <div className="flex items-center gap-3 font-mono-hud text-[11px] text-gray-400">
          <span className="bg-[#131722]/80 backdrop-blur px-2 py-0.5 rounded border border-[#1e2638]">
            CHEMISTRY: <span className="text-[#00f0ff] font-semibold">LFP (LiFePO4)</span>
          </span>
          <span className="bg-[#131722]/80 backdrop-blur px-2 py-0.5 rounded border border-[#1e2638]">
            POWER: <span className="text-[#10b981] font-semibold">2.5 MW / 10 MWh</span>
          </span>
          <span className="bg-[#131722]/80 backdrop-blur px-2 py-0.5 rounded border border-[#1e2638]">
            COOLING: <span className="text-[#f59e0b] font-semibold">HVAC ACTIVE (COP 3.2)</span>
          </span>
        </div>
      </div>

      {/* Interactive Controls Overlay */}
      <div className="absolute top-4 right-4 z-10 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-[#1e2638] bg-[#0d1117]/80 backdrop-blur p-1">
          <button
            onClick={() => setChargeState('charging')}
            className={`px-2.5 py-1 rounded text-xs font-mono-hud transition-all ${
              chargeState === 'charging' 
                ? 'bg-[#10b981]/20 text-[#10b981] border border-[#10b981]/40 shadow-[0_0_10px_rgba(16,185,129,0.3)]' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            CHARGE
          </button>
          <button
            onClick={() => setChargeState('discharging')}
            className={`px-2.5 py-1 rounded text-xs font-mono-hud transition-all ${
              chargeState === 'discharging' 
                ? 'bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/40 shadow-[0_0_10px_rgba(0,240,255,0.3)]' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            DISCHARGE
          </button>
          <button
            onClick={() => setChargeState('standby')}
            className={`px-2.5 py-1 rounded text-xs font-mono-hud transition-all ${
              chargeState === 'standby' 
                ? 'bg-[#8b5cf6]/20 text-[#8b5cf6] border border-[#8b5cf6]/40 shadow-[0_0_10px_rgba(139,92,246,0.3)]' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            STANDBY
          </button>
        </div>

        <button
          onClick={() => setWireframe(!wireframe)}
          className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono-hud backdrop-blur transition-all ${
            wireframe 
              ? 'border-[#00f0ff] bg-[#00f0ff]/20 text-[#00f0ff]' 
              : 'border-[#1e2638] bg-[#0d1117]/80 text-gray-400 hover:text-white'
          }`}
          title="Toggle Wireframe HUD X-Ray View"
        >
          X-RAY
        </button>
      </div>

      {/* Bottom Telemetry Ticker Overlay */}
      <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1e2638] bg-[#08090d]/85 backdrop-blur-md px-4 py-2.5">
        <div className="flex items-center gap-6">
          <div>
            <div className="font-mono-hud text-[10px] text-gray-400">STATE OF CHARGE</div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold text-white">{soc}%</span>
              <div className="h-2 w-24 rounded-full bg-[#1e2638] overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${
                    chargeState === 'charging' ? 'bg-[#10b981]' : chargeState === 'discharging' ? 'bg-[#00f0ff]' : 'bg-[#8b5cf6]'
                  }`}
                  style={{ width: `${soc}%` }}
                />
              </div>
            </div>
          </div>

          <div className="hidden sm:block border-l border-[#1e2638] pl-6">
            <div className="font-mono-hud text-[10px] text-gray-400">CORE TEMPERATURE</div>
            <div className="font-display text-lg font-bold text-[#f59e0b]">27.4°C <span className="text-[11px] text-gray-500 font-normal">/ 45°C limit</span></div>
          </div>

          <div className="hidden md:block border-l border-[#1e2638] pl-6">
            <div className="font-mono-hud text-[10px] text-gray-400">RAINFLOW CYCLE WEAR</div>
            <div className="font-display text-lg font-bold text-[#10b981]">0.024% <span className="text-[11px] text-gray-500 font-normal">(DoD: 72%)</span></div>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono-hud text-xs text-gray-400">
          <span className="text-gray-500">[Click & Drag to Rotate · Scroll to Zoom]</span>
        </div>
      </div>

      {/* 3D WebGL Canvas */}
      <Canvas camera={{ position: [0, 1.8, 4.8], fov: 42 }}>
        <ambientLight intensity={0.7} />
        <pointLight position={[10, 10, 10]} intensity={1.5} />
        <pointLight position={[-10, -5, -5]} intensity={0.6} color="#00f0ff" />
        <directionalLight position={[0, 8, 4]} intensity={1.0} />

        <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.3}>
          <IndustrialContainer chargeState={chargeState} isWireframe={wireframe} />
          <EnergyField chargeState={chargeState} />
        </Float>

        <OrbitControls 
          enablePan={false} 
          minDistance={3.2} 
          maxDistance={7.5}
          maxPolarAngle={Math.PI / 2 + 0.1}
          minPolarAngle={Math.PI / 6}
        />
      </Canvas>
    </div>
  );
}
