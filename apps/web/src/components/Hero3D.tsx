'use client';

import { Html, OrbitControls, Sparkles } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { motion } from 'framer-motion';
import { ArrowRight, Box, Pickaxe, ShieldCheck } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { shortenHash, type Block } from '@/lib/types';

interface Hero3DProps {
  blocks: Block[];
  latestBlockId?: number;
  onSelectBlock: (block: Block) => void;
}

function ChainLink({
  start,
  end,
}: {
  start: [number, number, number];
  end: [number, number, number];
}) {
  const { position, quaternion, length } = useMemo(() => {
    const vStart = new THREE.Vector3(...start);
    const vEnd = new THREE.Vector3(...end);
    const dir = new THREE.Vector3().subVectors(vEnd, vStart);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(vStart, vEnd).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    return {
      position: [mid.x, mid.y, mid.z] as [number, number, number],
      quaternion: quat,
      length: len,
    };
  }, [start, end]);

  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[0.03, 0.03, length, 8]} />
      <meshBasicMaterial color="#22d3ee" transparent opacity={0.45} />
    </mesh>
  );
}

function BlockNode({
  block,
  position,
  isLatest,
  onSelect,
}: {
  block: Block;
  position: [number, number, number];
  isLatest: boolean;
  onSelect: (b: Block) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.getElapsedTime();
    meshRef.current.rotation.y = t * 0.35 + block.index * 0.4;
    meshRef.current.rotation.x = Math.sin(t * 0.5 + block.index) * 0.12;
    const targetScale = hovered ? 1.18 : isLatest ? 1.12 : 1.0;
    meshRef.current.scale.lerp(
      new THREE.Vector3(targetScale, targetScale, targetScale),
      0.1
    );
  });

  const color = isLatest ? '#22d3ee' : hovered ? '#60a5fa' : '#3b82f6';

  return (
    <group position={position}>
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(block);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[1.15, 1.15, 1.15]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isLatest ? 0.9 : hovered ? 0.7 : 0.35}
          roughness={0.2}
          metalness={0.8}
          transparent
          opacity={0.88}
        />
      </mesh>
      <mesh rotation={[0.3, block.index * 0.4, 0]}>
        <boxGeometry args={[1.24, 1.24, 1.24]} />
        <meshBasicMaterial
          color={isLatest ? '#a5f3fc' : '#38bdf8'}
          wireframe
          transparent
          opacity={isLatest ? 0.7 : 0.3}
        />
      </mesh>
      <Html
        position={[0, -0.95, 0]}
        center
        distanceFactor={9}
        style={{ pointerEvents: 'none' }}
      >
        <div className="whitespace-nowrap rounded-md border border-cyan-400/30 bg-[#06080D]/85 px-2 py-0.5 font-mono text-[10px] text-cyan-200 shadow-lg backdrop-blur">
          #{block.index} · {block.txs.length} tx
        </div>
      </Html>
    </group>
  );
}

function ChainScene({
  blocks,
  onSelectBlock,
}: {
  blocks: Block[];
  onSelectBlock: (b: Block) => void;
}) {
  const displayBlocks = useMemo(() => {
    const slice = [...blocks].slice(0, 8).reverse(); // oldest -> newest
    return slice;
  }, [blocks]);

  const positions = useMemo(() => {
    const count = displayBlocks.length;
    const spacing = 2.4;
    const startX = -((count - 1) * spacing) / 2;
    return displayBlocks.map((_, idx) => {
      const x = startX + idx * spacing;
      const y = Math.sin(idx * 0.75) * 0.55;
      const z = Math.cos(idx * 0.6) * 0.45;
      return [x, y, z] as [number, number, number];
    });
  }, [displayBlocks]);

  const latestIndex = displayBlocks[displayBlocks.length - 1]?.index;

  return (
    <>
      <ambientLight intensity={0.45} />
      <pointLight position={[10, 10, 10]} intensity={1.8} color="#22d3ee" />
      <pointLight position={[-10, -8, -5]} intensity={1.2} color="#6366f1" />
      <Sparkles
        count={90}
        scale={[18, 8, 8]}
        size={1.6}
        speed={0.35}
        color="#38bdf8"
        opacity={0.55}
      />

      {positions.map((pos, idx) => {
        const block = displayBlocks[idx];
        return (
          <React.Fragment key={block.hash}>
            <BlockNode
              block={block}
              position={pos}
              isLatest={block.index === latestIndex}
              onSelect={onSelectBlock}
            />
            {idx < positions.length - 1 && (
              <ChainLink start={pos} end={positions[idx + 1]} />
            )}
          </React.Fragment>
        );
      })}

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        autoRotate
        autoRotateSpeed={0.35}
        maxPolarAngle={Math.PI / 1.8}
        minPolarAngle={Math.PI / 2.5}
      />
    </>
  );
}

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function FallbackChain({
  blocks,
  onSelectBlock,
}: {
  blocks: Block[];
  onSelectBlock: (b: Block) => void;
}) {
  const recent = [...blocks].slice(0, 6).reverse();
  return (
    <div className="flex h-full w-full items-center justify-center gap-3 overflow-x-auto px-6 py-8">
      {recent.map((b, i) => (
        <React.Fragment key={b.hash}>
          <button
            onClick={() => onSelectBlock(b)}
            className="glass-panel glass-panel-hover flex min-w-[120px] flex-col items-center rounded-2xl p-4 text-center"
          >
            <Box className="mb-2 h-7 w-7 text-cyan-400" />
            <span className="font-mono text-sm font-bold text-white">
              Block #{b.index}
            </span>
            <span className="mt-1 font-mono text-[11px] text-slate-400">
              {shortenHash(b.hash, 5, 4)}
            </span>
            <span className="mt-1 text-[11px] text-cyan-300">
              {b.txs.length} txs
            </span>
          </button>
          {i < recent.length - 1 && (
            <div className="h-0.5 w-6 shrink-0 bg-gradient-to-r from-cyan-500 to-blue-500" />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

export function Hero3D({ blocks, onSelectBlock }: Hero3DProps) {
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl');
      if (!gl) setWebglSupported(false);
    } catch {
      setWebglSupported(false);
    }
  }, []);

  return (
    <section className="relative overflow-hidden border-b border-white/10 pt-10 pb-12 sm:pt-14 sm:pb-16">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-4 py-1.5 text-xs font-medium text-cyan-300"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>SHA-256 Proof-of-Work · Ed25519 · P2P WebSocket Mesh</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.05 }}
            className="font-display text-4xl font-bold tracking-tight text-white sm:text-6xl"
          >
            South Africa&apos;s{' '}
            <span className="neon-text">Live Showcase Blockchain</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="mt-4 text-base text-slate-300 sm:text-lg"
          >
            Real blocks, real Proof-of-Work mining, client-signed Ed25519
            transactions, and native CAPE-20 tokens. Click any 3D block below to
            inspect its cryptographic state.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18 }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <a
              href="#mine"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.35)] transition hover:brightness-110"
            >
              <Pickaxe className="h-4 w-4" />
              Mine a Live Block
            </a>
            <a
              href="#tokens"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:border-cyan-400/40 hover:bg-white/10"
            >
              Launch a Token
              <ArrowRight className="h-4 w-4 text-cyan-400" />
            </a>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="glass-panel relative mt-10 h-[320px] w-full overflow-hidden rounded-3xl sm:h-[380px]"
        >
          <div className="pointer-events-none absolute top-4 left-5 z-10 flex items-center gap-2 rounded-full border border-white/10 bg-[#06080D]/75 px-3 py-1 text-[11px] text-slate-300 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
            Interactive 3D Chain · Drag to orbit · Click any block to inspect
          </div>

          {webglSupported && blocks.length > 0 ? (
            <WebGLErrorBoundary
              fallback={
                <FallbackChain blocks={blocks} onSelectBlock={onSelectBlock} />
              }
            >
              <Canvas camera={{ position: [0, 1.4, 9.2], fov: 44 }} dpr={[1, 2]}>
                <ChainScene blocks={blocks} onSelectBlock={onSelectBlock} />
              </Canvas>
            </WebGLErrorBoundary>
          ) : (
            <FallbackChain blocks={blocks} onSelectBlock={onSelectBlock} />
          )}
        </motion.div>
      </div>
    </section>
  );
}
