'use client';

import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Pickaxe,
  Plus,
  Send,
  Wallet,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { api } from '@/lib/api';
import {
  generateBrowserKeypair,
  importBrowserKeypair,
  signBrowserTransaction,
} from '@/lib/crypto';
import {
  CAPE_UNIT,
  formatCape,
  formatTokenAmount,
  shortenHash,
  type AddressInfo,
  type TokenDefinition,
  type WalletKeypair,
} from '@/lib/types';

interface WalletPanelProps {
  wallet: WalletKeypair | null;
  account: AddressInfo | null;
  tokens: TokenDefinition[];
  onWalletChange: (w: WalletKeypair | null) => void;
  onRefresh: () => void;
}

export function WalletPanel({
  wallet,
  account,
  tokens,
  onWalletChange,
  onRefresh,
}: WalletPanelProps) {
  const [importKey, setImportKey] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showPriv, setShowPriv] = useState(false);
  const [copied, setCopied] = useState(false);

  const [sendTo, setSendTo] = useState('');
  const [sendAmount, setSendAmount] = useState('5');
  const [sendFee, setSendFee] = useState('0.001');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleCreate = () => {
    const kp = generateBrowserKeypair();
    onWalletChange(kp);
    setStatus({ ok: true, msg: 'Created new Ed25519 wallet locally in browser.' });
  };

  const handleImport = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const kp = importBrowserKeypair(importKey);
      onWalletChange(kp);
      setImportKey('');
      setShowImport(false);
      setStatus({ ok: true, msg: 'Wallet imported locally.' });
    } catch (err) {
      setStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Invalid key',
      });
    }
  };

  const copyAddress = () => {
    if (!wallet) return;
    navigator.clipboard.writeText(wallet.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleFundByMining = async () => {
    if (!wallet) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await api.mineNodeBlock(wallet.address);
      setStatus({
        ok: true,
        msg: `Mined Block #${res.block.index} — +${formatCape(
          res.block.txs[0]?.amount ?? 0
        )} CAPE credited!`,
      });
      onRefresh();
    } catch (err) {
      setStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Mining failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet || !account) return;
    setBusy(true);
    setStatus(null);
    try {
      const amountUnits = Math.round(Number(sendAmount) * CAPE_UNIT);
      const feeUnits = Math.round(Number(sendFee) * CAPE_UNIT);
      const tx = signBrowserTransaction({
        wallet,
        type: 'TRANSFER',
        to: sendTo.trim(),
        amount: amountUnits,
        fee: feeUnits,
        nonce: account.nonce,
      });
      await api.submitTx(tx);
      setStatus({
        ok: true,
        msg: `Signed & queued tx ${shortenHash(tx.id)} in mempool! Mine a block to confirm.`,
      });
      setSendTo('');
      onRefresh();
    } catch (err) {
      setStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Transfer failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const tokenMap = new Map(tokens.map((t) => [t.id, t]));

  return (
    <section id="wallet" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Non-Custodial Ed25519 Wallet
          </h2>
          <p className="text-sm text-slate-400">
            Keys are generated and signed 100% in your browser — private keys never touch the server.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400/15 px-4 py-2 text-xs font-semibold text-cyan-300 border border-cyan-400/30 hover:bg-cyan-400/25"
          >
            <Plus className="h-3.5 w-3.5" />
            New Wallet
          </button>
          <button
            onClick={() => setShowImport((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Import Key
          </button>
        </div>
      </div>

      {showImport && (
        <form
          onSubmit={handleImport}
          className="glass-panel mb-6 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row"
        >
          <input
            type="password"
            value={importKey}
            onChange={(e) => setImportKey(e.target.value)}
            placeholder="Paste 64-char hex Ed25519 private key"
            className="flex-1 rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-cyan-400 px-5 py-2.5 text-xs font-semibold text-slate-950"
          >
            Import Locally
          </button>
        </form>
      )}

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

      {!wallet ? (
        <div className="glass-panel flex flex-col items-center justify-center rounded-3xl p-10 text-center">
          <Wallet className="mb-3 h-10 w-10 text-cyan-400" />
          <h3 className="font-display text-lg font-bold text-white">
            No Active Browser Wallet
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-400">
            Generate a fresh Ed25519 keypair in one click to mine CAPE, send
            transactions, and launch your own custom tokens.
          </p>
          <button
            onClick={handleCreate}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-400 px-6 py-3 text-sm font-semibold text-slate-950"
          >
            <Plus className="h-4 w-4" />
            Create Ed25519 Wallet
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Balance & QR */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-400">
                  Available Balance
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-white">
                  {formatCape(account?.balance ?? 0)}{' '}
                  <span className="text-lg text-cyan-400">CAPE</span>
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400">
                  Nonce: {account?.nonce ?? 0}
                </div>
              </div>
              <div className="rounded-xl bg-white p-2">
                <QRCodeSVG value={wallet.address} size={76} />
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs text-slate-200">
                <span className="truncate">{wallet.address}</span>
                <button
                  onClick={copyAddress}
                  className="ml-2 shrink-0 text-cyan-400 hover:text-cyan-300"
                  title="Copy address"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-[11px] text-slate-400">
                <span className="truncate">
                  {showPriv ? wallet.privateKey : '•'.repeat(40)}
                </span>
                <button
                  onClick={() => setShowPriv((v) => !v)}
                  className="ml-2 shrink-0 text-slate-400 hover:text-white"
                  title="Toggle private key"
                >
                  {showPriv ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <button
              onClick={handleFundByMining}
              disabled={busy}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 py-2.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-400/20 disabled:opacity-50"
            >
              <Pickaxe className="h-3.5 w-3.5" />
              Mine Block to Fund Wallet (+50 CAPE)
            </button>

            {/* Token holdings */}
            {account && Object.keys(account.tokens).length > 0 && (
              <div className="mt-5 border-t border-white/10 pt-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  CAPE-20 Holdings
                </div>
                <div className="space-y-1.5">
                  {Object.entries(account.tokens).map(([id, bal]) => {
                    const tok = tokenMap.get(id);
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-white">
                          {tok?.symbol ?? id}
                        </span>
                        <span className="font-mono text-cyan-300">
                          {formatTokenAmount(bal, tok?.decimals ?? 0)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Send & History */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
              <Send className="h-4 w-4 text-cyan-400" />
              Send Native CAPE
            </h3>
            <form onSubmit={handleSend} className="mt-4 grid gap-3 sm:grid-cols-12">
              <input
                type="text"
                required
                value={sendTo}
                onChange={(e) => setSendTo(e.target.value)}
                placeholder="Recipient address (cape1...)"
                className="rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 font-mono text-xs text-white placeholder-slate-500 focus:border-cyan-400/60 focus:outline-none sm:col-span-6"
              />
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={sendAmount}
                onChange={(e) => setSendAmount(e.target.value)}
                placeholder="Amount"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none sm:col-span-3"
              />
              <input
                type="number"
                step="0.0001"
                min="0"
                required
                value={sendFee}
                onChange={(e) => setSendFee(e.target.value)}
                placeholder="Fee"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none sm:col-span-3"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-400 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:brightness-110 disabled:opacity-50 sm:col-span-12"
              >
                <Send className="h-3.5 w-3.5" />
                Sign &amp; Broadcast Transaction
              </button>
            </form>

            <div className="mt-6 border-t border-white/10 pt-4">
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recent Wallet Activity
              </h4>
              {!account || account.transactions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No transactions yet for this address.
                </p>
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {account.transactions.slice(0, 10).map(({ tx, blockIndex, confirmed }) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-cyan-300">
                          {tx.type}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-slate-400">
                          {shortenHash(tx.id, 6, 5)}
                        </span>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-white">
                          {tx.amount > 0 ? `${formatCape(tx.amount)} CAPE` : 'Token Op'}
                        </div>
                        <div
                          className={`text-[10px] ${
                            confirmed ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {confirmed ? `Block #${blockIndex}` : 'Pending in Mempool'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
