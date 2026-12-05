import type { AddressInfo, Block, ChainStats, TokenDefinition, Transaction } from './types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '';
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? '';

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getStats: () => fetchJson<ChainStats>('/api/stats'),
  getBlocks: (limit = 20, offset = 0) =>
    fetchJson<{ total: number; blocks: Block[] }>(
      `/api/blocks?limit=${limit}&offset=${offset}`
    ),
  getBlock: (idOrHash: string | number) =>
    fetchJson<Block>(`/api/blocks/${idOrHash}`),
  getBlockTemplate: (miner: string) =>
    fetchJson<{
      index: number;
      timestamp: number;
      prevHash: string;
      merkleRoot: string;
      difficulty: number;
      txs: Transaction[];
    }>(`/api/blocks/template?miner=${encodeURIComponent(miner)}`),
  submitBlock: (block: Block) =>
    fetchJson<{ block: Block; stats: ChainStats }>('/api/blocks/submit', {
      method: 'POST',
      body: JSON.stringify(block),
    }),
  mineNodeBlock: (minerAddress: string) =>
    fetchJson<{ block: Block; stats: ChainStats }>('/api/mine', {
      method: 'POST',
      body: JSON.stringify({ minerAddress }),
    }),
  getMempool: () => fetchJson<{ txs: Transaction[] }>('/api/mempool'),
  submitTx: (tx: Transaction) =>
    fetchJson<{ tx: Transaction; mempoolSize: number }>('/api/tx', {
      method: 'POST',
      body: JSON.stringify(tx),
    }),
  getAddress: (address: string) =>
    fetchJson<AddressInfo>(`/api/address/${encodeURIComponent(address)}`),
  getTokens: () => fetchJson<{ tokens: TokenDefinition[] }>('/api/tokens'),
  search: (q: string) =>
    fetchJson<{ kind: string; result: unknown }>(
      `/api/search?q=${encodeURIComponent(q)}`
    ),
};
