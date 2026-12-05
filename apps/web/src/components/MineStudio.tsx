'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Cpu, Pickaxe, Sparkles, Zap } from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import { computeBlockHeaderHash, hashMeetsDifficulty } from '@/lib/crypto';
import { formatCape, shortenHash, type Block } from '@/lib/types';

interface MineStudioProps {
  minerAddress?: string;
  onBlockMined: (block: Block) => void;
}

const DEFAULT_MINER = 'cape10000000000000000000000000000000000000001';

export function MineStudio({ minerAddress, onBlockMined }: MineStudioProps) {
  const [mining, setMining] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [liveHash, setLiveHash] = useState<string>('');
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<number | null>(null);
  const [lastMined, setLastMined] = useState<Block | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const activeMiner = minerAddress || DEFAULT_MINER;

  const startBrowserMine = async () => {
    if (mining) return;
    setError(null);
    setMining(true);
    setCelebrate(false);
    cancelRef.current = false;

    try {
      const template = await api.getBlockTemplate(activeMiner);
      setTargetIndex(template.index);
      setDifficulty(template.difficulty);

      let currentNonce = 0;
      const batchSize = 250; // smooth 60fps UI updates while doing real SHA-256

      const step = async () => {
        if (cancelRef.current) {
          setMining(false);
          return;
        }

        let foundHash: string | null = null;
        let foundNonce = currentNonce;
        let lastCandidateHash = '';

        for (let i = 0; i < batchSize; i++) {
          const candidateHash = computeBlockHeaderHash({
            index: template.index,
            timestamp: template.timestamp,
            prevHash: template.prevHash,
            merkleRoot: template.merkleRoot,
            nonce: currentNonce,
            difficulty: template.difficulty,
          });
          lastCandidateHash = candidateHash;
          if (hashMeetsDifficulty(candidateHash, template.difficulty)) {
            foundHash = candidateHash;
            foundNonce = currentNonce;
            break;
          }
          currentNonce++;
        }

        setNonce(foundNonce);
        setLiveHash(foundHash ?? lastCandidateHash);

        if (foundHash) {
          const block: Block = {
            index: template.index,
            timestamp: template.timestamp,
            prevHash: template.prevHash,
            merkleRoot: template.merkleRoot,
            nonce: foundNonce,
            difficulty: template.difficulty,
            hash: foundHash,
            txs: template.txs,
          };
          const res = await api.submitBlock(block);
          setLastMined(res.block);
          setMining(false);
          setCelebrate(true);
          onBlockMined(res.block);
          setTimeout(() => setCelebrate(false), 2600);
        } else {
          requestAnimationFrame(step);
        }
      };

      requestAnimationFrame(step);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mining failed');
      setMining(false);
    }
  };

  return (
    <section id="mine" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8">
        {/* Celebratory particle burst */}
        <AnimatePresence>
          {celebrate && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
              {Array.from({ length: 18 }).map((_, i) => {
                const angle = (i / 18) * Math.PI * 2;
                const dist = 140 + (i % 3) * 65;
                return (
                  <motion.span
                    key={i}
                    initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    animate={{
                      opacity: 0,
                      x: Math.cos(angle) * dist,
                      y: Math.sin(angle) * dist,
                      scale: 0.2,
                    }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 1.1, ease: 'easeOut' }}
                    className="absolute h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_#22d3ee]"
                  />
                );
              })}
            </div>
          )}
        </AnimatePresence>

        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-300">
              <Cpu className="h-3.5 w-3.5" />
              Interactive SHA-256 Proof-of-Work
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
              Mine a Real Block in Your Browser
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Watch real SHA-256 nonces race against the network difficulty
              target. When your browser finds a valid hash, the block is
              broadcasted over P2P and rewards{' '}
              <span className="font-semibold text-cyan-300">
                {minerAddress ? 'your active wallet' : 'the showcase miner'}
              </span>
              .
            </p>

            <div className="mt-4 rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 font-mono text-xs text-slate-300">
              <span className="text-slate-500">Miner Reward Address: </span>
              <span className="text-cyan-300">{shortenHash(activeMiner, 12, 8)}</span>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={startBrowserMine}
                disabled={mining}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_30px_rgba(34,211,238,0.35)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Pickaxe className={`h-4 w-4 ${mining ? 'animate-bounce' : ''}`} />
                {mining ? 'Searching Nonce…' : 'Mine Block Now'}
              </button>
              {mining && (
                <button
                  onClick={() => {
                    cancelRef.current = true;
                  }}
                  className="rounded-xl border border-white/15 px-4 py-3 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
              )}
            </div>

            {error && (
              <p className="mt-3 text-xs text-rose-400">{error}</p>
            )}
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-white/10 bg-[#06080D]/80 p-5 font-mono text-xs">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="flex items-center gap-2 text-slate-400">
                  <Zap className="h-3.5 w-3.5 text-cyan-400" />
                  LIVE NONCE ENGINE
                </span>
                <span className="text-cyan-300">
                  {targetIndex !== null ? `Candidate #${targetIndex}` : 'Idle'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    Current Nonce
                  </div>
                  <div className="mt-1 text-xl font-bold text-white">
                    {nonce.toLocaleString('en-US')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    Target Difficulty
                  </div>
                  <div className="mt-1 text-xl font-bold text-cyan-400">
                    {difficulty?.toLocaleString('en-US') ?? '—'}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Candidate SHA-256 Digest
                </div>
                <div className="mt-1 truncate rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-[11px] text-slate-300">
                  {liveHash || 'Click "Mine Block Now" to begin hashing…'}
                </div>
              </div>

              {lastMined && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-300"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Block #{lastMined.index} confirmed! (+
                      {formatCape(lastMined.txs[0]?.amount ?? 0)} CAPE)
                    </span>
                  </div>
                  <Sparkles className="h-4 w-4 shrink-0" />
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
