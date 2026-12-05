'use client';

import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Building2,
  Code2,
  Globe2,
  Lock,
  ShieldCheck,
} from 'lucide-react';

const SERVICES = [
  {
    step: '01',
    title: 'Custom Protocol & Consensus Engineering',
    desc: 'From PoW/PoS state machines to deterministic rollups and P2P networking, we architect verifiable ledger infrastructure tailored to throughput and auditability.',
    icon: Code2,
  },
  {
    step: '02',
    title: 'Real-World Asset & Tokenization Rails',
    desc: 'Built-in asset standards for ZAR-backed stablecoins, renewable energy credits, and regulated institutional settlement with cryptographic supply guarantees.',
    icon: Building2,
  },
  {
    step: '03',
    title: 'Applied Cryptography & Security Audits',
    desc: 'Ed25519 key custody flows, replay-protected execution, Merkle state proofs, and zero-trust API boundaries engineered for high-assurance environments.',
    icon: Lock,
  },
  {
    step: '04',
    title: 'Full-Stack Web3 & 3D Telemetry',
    desc: 'Investor-ready explorers, real-time WebSocket telemetry, and non-custodial browser wallets that make complex distributed systems intuitive.',
    icon: Globe2,
  },
];

export function LabsStory() {
  return (
    <section
      id="labs"
      className="relative border-t border-white/10 bg-gradient-to-b from-transparent via-[#0B1120]/60 to-transparent py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5 }}
          className="max-w-3xl"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Engineered in Cape Town, South Africa
          </div>
          <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            What CapeChain Labs Does
          </h2>
          <p className="mt-3 text-base text-slate-300">
            We partner with fintechs, energy grids, and forward-thinking
            enterprises across Africa and globally to ship production-grade
            blockchain systems—without hype, bloated gas fees, or fragile demos.
          </p>
        </motion.div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {SERVICES.map((srv, idx) => {
            const Icon = srv.icon;
            return (
              <motion.div
                key={srv.step}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="glass-panel glass-panel-hover rounded-3xl p-7"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-500">
                    {srv.step}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-xl font-bold text-white">
                  {srv.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {srv.desc}
                </p>
              </motion.div>
            );
          })}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="glass-panel mt-12 flex flex-col items-start justify-between gap-6 rounded-3xl border-cyan-400/25 p-8 sm:flex-row sm:items-center"
        >
          <div>
            <h3 className="font-display text-2xl font-bold text-white">
              Building a Ledger, Settlement Rail, or Token Ecosystem?
            </h3>
            <p className="mt-1 text-sm text-slate-300">
              Talk directly with the CapeChain Labs engineering team about a
              pilot, architecture review, or custom deployment.
            </p>
          </div>
          <a
            href="mailto:hello@capechainlabs.co.za?subject=CapeChain%20Labs%20Pilot%20Inquiry"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-400 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.3)] transition hover:brightness-110"
          >
            Partner with CapeChain Labs
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </motion.div>
      </div>
    </section>
  );
}
