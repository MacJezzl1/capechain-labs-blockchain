'use client';

import { motion } from 'framer-motion';
import {
  Activity,
  Blocks,
  Coins,
  Cpu,
  Gauge,
  Layers,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatCape, type ChainStats } from '@/lib/types';

function AnimatedCounter({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const diff = value - start;
    if (diff === 0) return;
    const duration = 450;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + diff * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const formatted = Number.isInteger(value)
    ? Math.round(display).toLocaleString('en-US')
    : display.toFixed(2);

  return (
    <span>
      {formatted}
      {suffix}
    </span>
  );
}

export function LiveDashboard({ stats }: { stats: ChainStats | null }) {
  const cards = [
    {
      label: 'Block Height',
      value: stats?.height ?? 0,
      suffix: '',
      sub: `${stats?.totalTransactions ?? 0} total txs`,
      icon: Blocks,
      accent: 'text-cyan-400',
    },
    {
      label: 'Est. Hash Rate',
      value: stats?.estimatedHashRate ?? 0,
      suffix: ' H/s',
      sub: `Difficulty ${stats?.difficulty?.toLocaleString() ?? '—'}`,
      icon: Cpu,
      accent: 'text-blue-400',
    },
    {
      label: 'Mempool Queue',
      value: stats?.mempoolSize ?? 0,
      suffix: ' txs',
      sub: 'Fee-prioritized',
      icon: Layers,
      accent: 'text-indigo-400',
    },
    {
      label: 'Throughput',
      value: stats?.tps ?? 0,
      suffix: ' TPS',
      sub: `Target ${(stats?.targetBlockTimeMs ?? 10000) / 1000}s / block`,
      icon: Zap,
      accent: 'text-emerald-400',
    },
    {
      label: 'Block Reward',
      value: stats ? Number((stats.currentBlockReward / 1_000_000).toFixed(2)) : 50,
      suffix: ' CAPE',
      sub: `Halving in ${stats?.blocksUntilHalving ?? 100} blocks`,
      icon: Coins,
      accent: 'text-amber-400',
    },
    {
      label: 'CAPE-20 Tokens',
      value: stats?.totalTokens ?? 0,
      suffix: '',
      sub: `${stats?.peers ?? 0} P2P peers linked`,
      icon: Gauge,
      accent: 'text-pink-400',
    },
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-cyan-400" />
          <h2 className="font-display text-xl font-bold text-white">
            Live Network Telemetry
          </h2>
        </div>
        <span className="font-mono text-xs text-slate-400">
          Avg block time:{' '}
          {stats ? `${(stats.avgBlockTimeMs / 1000).toFixed(1)}s` : '—'} ·
          Reward: {stats ? `${formatCape(stats.currentBlockReward)} CAPE` : '—'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="glass-panel glass-panel-hover rounded-2xl p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">
                  {card.label}
                </span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-white">
                <AnimatedCounter value={card.value} suffix={card.suffix} />
              </div>
              <div className="mt-1 text-[11px] text-slate-400">{card.sub}</div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
