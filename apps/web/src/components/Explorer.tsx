'use client';

import { Box, Clock, FileCode2, Search, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import {
  formatCape,
  shortenHash,
  type Block,
  type Transaction,
} from '@/lib/types';

interface ExplorerProps {
  blocks: Block[];
  mempool: Transaction[];
  selectedBlock: Block | null;
  onSelectBlock: (block: Block | null) => void;
}

export function Explorer({
  blocks,
  mempool,
  selectedBlock,
  onSelectBlock,
}: ExplorerProps) {
  const [query, setQuery] = useState('');
  const [searchResult, setSearchResult] = useState<{
    kind: string;
    result: unknown;
  } | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await api.search(query.trim());
      if (res.kind === 'block') {
        onSelectBlock(res.result as Block);
        setSearchResult(null);
      } else {
        setSearchResult(res);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Not found');
      setSearchResult(null);
    } finally {
      setSearching(false);
    }
  };

  return (
    <section id="explorer" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Block &amp; Transaction Explorer
          </h2>
          <p className="text-sm text-slate-400">
            Search by block height, hash, transaction ID, cape1 address, or token symbol.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex w-full max-w-md gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Block #, hash, tx, cape1..., or ZARX"
              className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 pr-3 pl-10 text-sm text-white placeholder-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-xl bg-cyan-400/15 px-4 py-2.5 text-sm font-medium text-cyan-300 border border-cyan-400/30 hover:bg-cyan-400/25"
          >
            {searching ? '…' : 'Search'}
          </button>
        </form>
      </div>

      {searchError && (
        <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {searchError}
        </div>
      )}

      {searchResult && (
        <div className="glass-panel mb-6 rounded-2xl p-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <span className="font-mono text-xs uppercase tracking-wider text-cyan-300">
              Search Result · {searchResult.kind}
            </span>
            <button
              onClick={() => setSearchResult(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="mt-3 max-h-72 overflow-auto font-mono text-xs text-slate-200">
            {JSON.stringify(searchResult.result, null, 2)}
          </pre>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Blocks */}
        <div className="glass-panel rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
              <Box className="h-4 w-4 text-cyan-400" />
              Latest Blocks
            </h3>
            <span className="text-xs text-slate-400">Click a block to inspect</span>
          </div>
          <div className="space-y-2.5">
            {blocks.slice(0, 7).map((b) => (
              <button
                key={b.hash}
                onClick={() => onSelectBlock(b)}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition hover:border-cyan-400/40 hover:bg-white/[0.06]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-400/10 font-mono text-sm font-bold text-cyan-300">
                    #{b.index}
                  </div>
                  <div>
                    <div className="font-mono text-xs text-white">
                      {shortenHash(b.hash, 10, 8)}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {new Date(b.timestamp).toLocaleTimeString()} · Nonce{' '}
                      {b.nonce}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-cyan-300">
                    {b.txs.length} {b.txs.length === 1 ? 'tx' : 'txs'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Diff {b.difficulty}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Live Mempool */}
        <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
              <FileCode2 className="h-4 w-4 text-indigo-400" />
              Live Mempool ({mempool.length})
            </h3>
            <span className="text-xs text-slate-400">Fee-ordered</span>
          </div>

          {mempool.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 text-center text-xs text-slate-400">
              <p>Mempool is currently clear.</p>
              <p className="mt-1 text-slate-500">
                Send CAPE or launch a token to see pending txs queue here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {mempool.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                      {tx.type}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-300">
                      Fee: {formatCape(tx.fee, 6)} CAPE
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-slate-300">
                    {shortenHash(tx.from, 8, 5)} → {shortenHash(tx.to, 8, 5)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Block Inspector Modal */}
      {selectedBlock && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => onSelectBlock(null)}
        >
          <div
            className="glass-panel max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  Block #{selectedBlock.index}
                </h3>
                <p className="font-mono text-xs text-cyan-300">
                  {selectedBlock.hash}
                </p>
              </div>
              <button
                onClick={() => onSelectBlock(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="text-slate-400">Nonce</div>
                <div className="mt-1 font-mono font-bold text-white">
                  {selectedBlock.nonce}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="text-slate-400">Difficulty</div>
                <div className="mt-1 font-mono font-bold text-cyan-300">
                  {selectedBlock.difficulty}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="text-slate-400">Transactions</div>
                <div className="mt-1 font-mono font-bold text-white">
                  {selectedBlock.txs.length}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="text-slate-400">Timestamp</div>
                <div className="mt-1 font-mono font-bold text-white">
                  {new Date(selectedBlock.timestamp).toLocaleTimeString()}
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-[11px] text-slate-300">
              <div className="truncate">
                <span className="text-slate-500">PrevHash: </span>
                {selectedBlock.prevHash}
              </div>
              <div className="truncate">
                <span className="text-slate-500">MerkleRoot: </span>
                {selectedBlock.merkleRoot}
              </div>
            </div>

            <div className="mt-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Included Transactions ({selectedBlock.txs.length})
              </h4>
              <div className="space-y-2">
                {selectedBlock.txs.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                        {tx.type}
                      </span>
                      <span className="font-mono text-white">
                        {tx.amount > 0 ? `${formatCape(tx.amount)} CAPE` : 'Payload Tx'}
                      </span>
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                      {shortenHash(tx.from, 10, 6)} → {shortenHash(tx.to, 10, 6)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
