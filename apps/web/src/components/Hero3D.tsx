'use client';

import { motion } from 'framer-motion';
import { ArrowRight, Box, Pickaxe, ShieldCheck } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { shortenHash, type Block } from '@/lib/types';

interface Hero3DProps {
  blocks: Block[];
  onSelectBlock: (block: Block) => void;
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [hoveredBlock, setHoveredBlock] = useState<Block | null>(null);
  const onSelectRef = useRef(onSelectBlock);
  onSelectRef.current = onSelectBlock;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || blocks.length === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglSupported(false);
      return;
    }

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 360;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 1.3, 9.5);

    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambient);
    const light1 = new THREE.PointLight(0x22d3ee, 2.2, 40);
    light1.position.set(10, 10, 10);
    scene.add(light1);
    const light2 = new THREE.PointLight(0x6366f1, 1.5, 40);
    light2.position.set(-10, -8, -5);
    scene.add(light2);

    // Ambient particles
    const starCount = 140;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 20;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 10;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.06,
      transparent: true,
      opacity: 0.65,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Chain group
    const chainGroup = new THREE.Group();
    scene.add(chainGroup);

    const displayBlocks = [...blocks].slice(0, 8).reverse();
    const spacing = 2.35;
    const startX = -((displayBlocks.length - 1) * spacing) / 2;
    const latestIndex = displayBlocks[displayBlocks.length - 1]?.index;

    const interactiveMeshes: Array<{ mesh: THREE.Mesh; wire: THREE.Mesh; block: Block }> = [];
    const positions: THREE.Vector3[] = [];

    displayBlocks.forEach((block, idx) => {
      const x = startX + idx * spacing;
      const y = Math.sin(idx * 0.75) * 0.55;
      const z = Math.cos(idx * 0.6) * 0.45;
      const pos = new THREE.Vector3(x, y, z);
      positions.push(pos);

      const isLatest = block.index === latestIndex;
      const color = isLatest ? 0x22d3ee : 0x3b82f6;

      const geo = new THREE.BoxGeometry(1.12, 1.12, 1.12);
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: isLatest ? 0.85 : 0.35,
        roughness: 0.2,
        metalness: 0.8,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.userData = { block };
      chainGroup.add(mesh);

      const wireGeo = new THREE.BoxGeometry(1.22, 1.22, 1.22);
      const wireMat = new THREE.MeshBasicMaterial({
        color: isLatest ? 0xa5f3fc : 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: isLatest ? 0.7 : 0.28,
      });
      const wire = new THREE.Mesh(wireGeo, wireMat);
      wire.position.copy(pos);
      chainGroup.add(wire);

      interactiveMeshes.push({ mesh, wire, block });

      if (idx > 0) {
        const prev = positions[idx - 1];
        const dir = new THREE.Vector3().subVectors(pos, prev);
        const len = dir.length();
        const mid = new THREE.Vector3().addVectors(prev, pos).multiplyScalar(0.5);
        const linkGeo = new THREE.CylinderGeometry(0.03, 0.03, len, 8);
        const linkMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.45,
        });
        const link = new THREE.Mesh(linkGeo, linkMat);
        link.position.copy(mid);
        link.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          dir.clone().normalize()
        );
        chainGroup.add(link);
      }
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let prevPointerX = 0;
    let targetRotY = 0;
    let hoveredMesh: THREE.Mesh | null = null;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        targetRotY += (e.clientX - prevPointerX) * 0.006;
        prevPointerX = e.clientX;
      }
      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        interactiveMeshes.map((i) => i.mesh),
        false
      );
      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh;
        hoveredMesh = hitMesh;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredBlock(hitMesh.userData.block as Block);
      } else {
        hoveredMesh = null;
        renderer.domElement.style.cursor = isDragging ? 'grabbing' : 'grab';
        setHoveredBlock(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevPointerX = e.clientX;
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        interactiveMeshes.map((i) => i.mesh),
        false
      );
      if (hits.length > 0) {
        const blk = hits[0].object.userData.block as Block;
        onSelectRef.current(blk);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      stars.rotation.y = t * 0.02;
      if (!isDragging) {
        targetRotY = Math.sin(t * 0.25) * 0.12;
      }
      chainGroup.rotation.y += (targetRotY - chainGroup.rotation.y) * 0.06;

      for (const item of interactiveMeshes) {
        const isHov = hoveredMesh === item.mesh;
        item.mesh.rotation.y = t * 0.35 + item.block.index * 0.4;
        item.mesh.rotation.x = Math.sin(t * 0.5 + item.block.index) * 0.12;
        item.wire.rotation.copy(item.mesh.rotation);
        const s = isHov ? 1.18 : item.block.index === latestIndex ? 1.1 : 1.0;
        item.mesh.scale.lerp(new THREE.Vector3(s, s, s), 0.1);
        item.wire.scale.copy(item.mesh.scale);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.dispose();
    };
  }, [blocks]);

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
            <span>SHA-256 Proof-of-Work · Ed25519 · Supabase Cloud Ledger</span>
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
            {hoveredBlock
              ? `Block #${hoveredBlock.index} · ${hoveredBlock.txs.length} txs · Click to inspect`
              : 'Interactive 3D Chain · Drag to orbit · Click any block to inspect'}
          </div>

          {webglSupported && blocks.length > 0 ? (
            <div ref={containerRef} className="h-full w-full" />
          ) : (
            <FallbackChain blocks={blocks} onSelectBlock={onSelectBlock} />
          )}
        </motion.div>
      </div>
    </section>
  );
}
