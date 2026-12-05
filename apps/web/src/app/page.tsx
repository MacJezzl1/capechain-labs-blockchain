'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { Explorer } from '@/components/Explorer';
import { Footer } from '@/components/Footer';
import { LabsStory } from '@/components/LabsStory';
import { LiveDashboard } from '@/components/LiveDashboard';
import { MineStudio } from '@/components/MineStudio';
import { Navbar } from '@/components/Navbar';
import { TokenStudio } from '@/components/TokenStudio';
import { WalletPanel } from '@/components/WalletPanel';

const Hero3D = dynamic(
  () => import('@/components/Hero3D').then((m) => m.Hero3D),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="glass-panel h-[420px] w-full animate-pulse rounded-3xl" />
      </div>
    ),
  }
);
import { createClient } from '@supabase/supabase-js';
import { api, WS_URL } from '@/lib/api';
import type {
  AddressInfo,
  Block,
  ChainStats,
  TokenDefinition,
  Transaction,
  WalletKeypair,
} from '@/lib/types';

const WALLET_STORAGE_KEY = 'capechain_wallet_v1';

export default function HomePage() {
  const [stats, setStats] = useState<ChainStats | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [mempool, setMempool] = useState<Transaction[]>([]);
  const [tokens, setTokens] = useState<TokenDefinition[]>([]);
  const [connected, setConnected] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<Block | null>(null);

  const [wallet, setWallet] = useState<WalletKeypair | null>(null);
  const [account, setAccount] = useState<AddressInfo | null>(null);
  const [nodeOffline, setNodeOffline] = useState(false);

  const loadAll = useCallback(async (activeAddress?: string) => {
    try {
      const [s, b, m, t] = await Promise.all([
        api.getStats(),
        api.getBlocks(20, 0),
        api.getMempool(),
        api.getTokens(),
      ]);
      setStats(s);
      setBlocks(b.blocks);
      setMempool(m.txs);
      setTokens(t.tokens);
      setNodeOffline(false);

      if (activeAddress) {
        const addrInfo = await api.getAddress(activeAddress);
        setAccount(addrInfo);
      }
    } catch {
      setNodeOffline(true);
    }
  }, []);

  // Load saved local wallet
  useEffect(() => {
    try {
      const raw = localStorage.getItem(WALLET_STORAGE_KEY);
      if (raw) {
        setWallet(JSON.parse(raw) as WalletKeypair);
      }
    } catch {
      // Ignore invalid localStorage
    }
  }, []);

  const handleWalletChange = useCallback(
    (w: WalletKeypair | null) => {
      setWallet(w);
      if (w) {
        localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(w));
        loadAll(w.address);
      } else {
        localStorage.removeItem(WALLET_STORAGE_KEY);
        setAccount(null);
      }
    },
    [loadAll]
  );

  // Initial fetch + Supabase Realtime (or WebSocket if NEXT_PUBLIC_WS_URL is set)
  useEffect(() => {
    loadAll(wallet?.address);

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('http')) {
      try {
        const supabase = createClient(supabaseUrl, supabaseAnonKey);
        const channel = supabase
          .channel('capechain-live')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'capechain_blocks' },
            () => {
              loadAll(wallet?.address);
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'capechain_mempool' },
            () => {
              loadAll(wallet?.address);
            }
          )
          .subscribe((status) => {
            setConnected(status === 'SUBSCRIBED');
          });

        return () => {
          supabase.removeChannel(channel);
        };
      } catch {
        setConnected(true);
      }
    }

    if (WS_URL) {
      let ws: WebSocket | null = null;
      let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

      const connectWs = () => {
        try {
          ws = new WebSocket(WS_URL);
          ws.onopen = () => {
            setConnected(true);
            setNodeOffline(false);
          };
          ws.onmessage = () => {
            loadAll(wallet?.address);
          };
          ws.onclose = () => {
            setConnected(false);
            reconnectTimer = setTimeout(connectWs, 3000);
          };
          ws.onerror = () => {
            setConnected(false);
          };
        } catch {
          setConnected(false);
        }
      };

      connectWs();
      return () => {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        ws?.close();
      };
    }

    // Fallback: mark connected to same-origin API
    setConnected(true);
  }, [loadAll, wallet?.address]);

  return (
    <div className="min-h-screen bg-[#06080D] text-slate-100">
      <Navbar
        connected={connected}
        height={stats?.height ?? 0}
        nodeName={stats?.nodeName}
      />

      {nodeOffline && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center text-xs text-amber-200">
          CapeChain Node API is unreachable at{' '}
          <span className="font-mono font-semibold">
            {process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}
          </span>
          . Start the node with{' '}
          <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono">
            pnpm dev:node
          </code>
          .
        </div>
      )}

      <main>
        <Hero3D blocks={blocks} onSelectBlock={setSelectedBlock} />
        <LiveDashboard stats={stats} />
        <MineStudio
          minerAddress={wallet?.address}
          onBlockMined={() => loadAll(wallet?.address)}
        />
        <Explorer
          blocks={blocks}
          mempool={mempool}
          selectedBlock={selectedBlock}
          onSelectBlock={setSelectedBlock}
        />
        <WalletPanel
          wallet={wallet}
          account={account}
          tokens={tokens}
          onWalletChange={handleWalletChange}
          onRefresh={() => loadAll(wallet?.address)}
        />
        <TokenStudio
          wallet={wallet}
          account={account}
          tokens={tokens}
          onRefresh={() => loadAll(wallet?.address)}
        />
        <LabsStory />
      </main>

      <Footer />
    </div>
  );
}
