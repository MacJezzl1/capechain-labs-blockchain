'use client';

import { Activity, Cpu, Layers, Pickaxe, Search, Sparkles, Wallet } from 'lucide-react';
import Image from 'next/image';

interface NavbarProps {
  connected: boolean;
  height: number;
  nodeName?: string;
}

const NAV_ITEMS = [
  { label: 'Explorer', href: '#explorer', icon: Search },
  { label: 'Mine', href: '#mine', icon: Pickaxe },
  { label: 'Wallet', href: '#wallet', icon: Wallet },
  { label: 'Token Studio', href: '#tokens', icon: Sparkles },
  { label: 'CapeChain Labs', href: '#labs', icon: Layers },
];

export function Navbar({ connected, height, nodeName }: NavbarProps) {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#06080D]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <a href="#" className="flex items-center gap-3 group">
          <div className="relative h-9 w-9 overflow-hidden rounded-xl border border-cyan-400/30 bg-[#15181E] shadow-[0_0_20px_rgba(34,211,238,0.2)] transition group-hover:border-cyan-400/60">
            <Image
              src="/logo.png"
              alt="CapeChain Labs Logo"
              fill
              className="object-cover"
              priority
            />
          </div>
          <div>
            <div className="font-display text-base font-bold tracking-tight text-white">
              Cape<span className="text-cyan-400">Chain</span>
            </div>
            <div className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
              by CapeChain Labs
            </div>
          </div>
        </a>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.href}
                href={item.href}
                className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
              >
                <Icon className="h-3.5 w-3.5 text-cyan-400" />
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300 sm:flex">
            <Cpu className="h-3.5 w-3.5 text-blue-400" />
            <span className="font-mono">#{height}</span>
          </div>
          <div
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
              connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
            title={nodeName ?? 'CapeChain Node'}
          >
            <span className="relative flex h-2 w-2">
              {connected && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </span>
            <Activity className="h-3 w-3 sm:hidden" />
            <span className="hidden sm:inline">
              {connected ? 'Live Network' : 'Reconnecting'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
