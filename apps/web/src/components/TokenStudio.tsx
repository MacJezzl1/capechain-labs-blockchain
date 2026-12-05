'use client';

import { Coins, Flame, PlusCircle, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { signBrowserTransaction } from '@/lib/crypto';
import {
  formatTokenAmount,
  shortenHash,
  type AddressInfo,
  type TokenDefinition,
  type WalletKeypair,
} from '@/lib/types';

interface TokenStudioProps {
  wallet: WalletKeypair | null;
  account: AddressInfo | null;
  tokens: TokenDefinition[];
  onRefresh: () => void;
}

export function TokenStudio({
  wallet,
  account,
  tokens,
  onRefresh,
}: TokenStudioProps) {
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [supply, setSupply] = useState('1000000');
  const [decimals, setDecimals] = useState('2');
  const [mintable, setMintable] = useState(true);

  const [selectedTokenId, setSelectedTokenId] = useState<string>('');
  const [actionMode, setActionMode] = useState<'MINT' | 'TRANSFER' | 'BURN'>('TRANSFER');
  const [actionTo, setActionTo] = useState('');
  const [actionAmount, setActionAmount] = useState('100');

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet || !account) {
      setStatus({ ok: false, msg: 'Create or import a wallet first.' });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const dec = Number(decimals);
      const rawSupply = Math.round(Number(supply) * Math.pow(10, dec));
      const tx = signBrowserTransaction({
        wallet,
        type: 'TOKEN_CREATE',
        to: wallet.address,
        amount: 0,
        fee: 1000,
        nonce: account.nonce,
        payload: {
          name: name.trim(),
          symbol: symbol.trim().toUpperCase(),
          initialSupply: rawSupply,
          decimals: dec,
          mintable,
        },
      });
      await api.submitTx(tx);
      setStatus({
        ok: true,
        msg: `Token ${symbol.toUpperCase()} queued in mempool! Mine a block to deploy on-chain.`,
      });
      setName('');
      setSymbol('');
      onRefresh();
    } catch (err) {
      setStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Token creation failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTokenAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet || !account) {
      setStatus({ ok: false, msg: 'Create or import a wallet first.' });
      return;
    }
    const token = tokens.find((t) => t.id === selectedTokenId) ?? tokens[0];
    if (!token) return;

    setBusy(true);
    setStatus(null);
    try {
      const rawAmt = Math.round(
        Number(actionAmount) * Math.pow(10, token.decimals)
      );
      const txType =
        actionMode === 'MINT'
          ? 'TOKEN_MINT'
          : actionMode === 'BURN'
          ? 'TOKEN_BURN'
          : 'TOKEN_TRANSFER';

      const payload: Record<string, unknown> =
        actionMode === 'BURN'
          ? { tokenId: token.id, amount: rawAmt }
          : { tokenId: token.id, to: actionTo.trim(), amount: rawAmt };

      const tx = signBrowserTransaction({
        wallet,
        type: txType,
        to: actionMode === 'BURN' ? wallet.address : actionTo.trim(),
        amount: 0,
        fee: 1000,
        nonce: account.nonce,
        payload,
      });
      await api.submitTx(tx);
      setStatus({
        ok: true,
        msg: `${actionMode} for ${token.symbol} queued in mempool! Mine a block to confirm.`,
      });
      onRefresh();
    } catch (err) {
      setStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Token action failed',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="tokens" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-3 py-1 text-xs font-medium text-indigo-300">
          <Sparkles className="h-3.5 w-3.5" />
          Native CAPE-20 Token Standard
        </div>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">
          Token Studio
        </h2>
        <p className="text-sm text-slate-400">
          Launch custom digital assets directly on CapeChain consensus—no external smart-contract VM overhead.
        </p>
      </div>

      {status && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-xs ${
            status.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {status.msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Launch Form */}
        <form
          onSubmit={handleCreateToken}
          className="glass-panel rounded-2xl p-6 lg:col-span-5"
        >
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
            <PlusCircle className="h-4 w-4 text-cyan-400" />
            Launch a New Token
          </h3>
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Token Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Cape Solar Credit"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Symbol</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={10}
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  placeholder="SOLR"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white focus:border-cyan-400/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Decimals</label>
                <input
                  type="number"
                  min={0}
                  max={6}
                  required
                  value={decimals}
                  onChange={(e) => setDecimals(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white focus:border-cyan-400/60 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Initial Supply
              </label>
              <input
                type="number"
                min={1}
                required
                value={supply}
                onChange={(e) => setSupply(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white focus:border-cyan-400/60 focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 pt-1 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={mintable}
                onChange={(e) => setMintable(e.target.checked)}
                className="rounded border-white/20 bg-black/40 text-cyan-400"
              />
              Creator can mint additional supply
            </label>
            <button
              type="submit"
              disabled={busy || !wallet}
              className="mt-2 w-full rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-400 py-3 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
            >
              {wallet ? 'Deploy Token to Mempool' : 'Create a Wallet First'}
            </button>
          </div>
        </form>

        {/* Token Registry + Actions */}
        <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
            <Coins className="h-4 w-4 text-cyan-400" />
            On-Chain Token Registry ({tokens.length})
          </h3>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {tokens.map((tok) => (
              <div
                key={tok.id}
                onClick={() => setSelectedTokenId(tok.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition ${
                  (selectedTokenId || tokens[0]?.id) === tok.id
                    ? 'border-cyan-400/50 bg-cyan-400/10'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-white">
                    {tok.symbol}
                  </span>
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                    Block #{tok.createdAtBlock}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-slate-300">{tok.name}</div>
                <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400">
                  <span>
                    Supply: {formatTokenAmount(tok.totalSupply, tok.decimals)}
                  </span>
                  <span>{shortenHash(tok.id, 6, 4)}</span>
                </div>
              </div>
            ))}
          </div>

          {tokens.length > 0 && (
            <form
              onSubmit={handleTokenAction}
              className="mt-5 border-t border-white/10 pt-5"
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {(['TRANSFER', 'MINT', 'BURN'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setActionMode(m)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      actionMode === m
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-12">
                {actionMode !== 'BURN' && (
                  <input
                    type="text"
                    required
                    value={actionTo}
                    onChange={(e) => setActionTo(e.target.value)}
                    placeholder="Recipient cape1..."
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white sm:col-span-6"
                  />
                )}
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={actionAmount}
                  onChange={(e) => setActionAmount(e.target.value)}
                  placeholder="Amount"
                  className={`rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white ${
                    actionMode === 'BURN' ? 'sm:col-span-8' : 'sm:col-span-3'
                  }`}
                />
                <button
                  type="submit"
                  disabled={busy || !wallet}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50 sm:col-span-3"
                >
                  {actionMode === 'BURN' ? (
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Send className="h-3.5 w-3.5 text-cyan-400" />
                  )}
                  Execute
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
