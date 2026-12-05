export const CAPE_DECIMALS = 6;
export const CAPE_UNIT = 1_000_000;

export type TransactionType =
  | 'COINBASE'
  | 'TRANSFER'
  | 'TOKEN_CREATE'
  | 'TOKEN_MINT'
  | 'TOKEN_TRANSFER'
  | 'TOKEN_BURN';

export interface Transaction {
  id: string;
  type: TransactionType;
  from: string;
  to: string;
  amount: number;
  fee: number;
  nonce: number;
  timestamp: number;
  payload?: Record<string, unknown>;
  publicKey: string;
  signature: string;
}

export interface Block {
  index: number;
  timestamp: number;
  prevHash: string;
  merkleRoot: string;
  nonce: number;
  difficulty: number;
  hash: string;
  txs: Transaction[];
}

export interface TokenDefinition {
  id: string;
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: number;
  creator: string;
  mintable: boolean;
  createdAtBlock: number;
  createdAtTimestamp: number;
}

export interface ChainStats {
  height: number;
  latestHash: string;
  difficulty: number;
  targetBlockTimeMs: number;
  avgBlockTimeMs: number;
  estimatedHashRate: number;
  mempoolSize: number;
  totalTransactions: number;
  totalTokens: number;
  currentBlockReward: number;
  blocksUntilHalving: number;
  tps: number;
  nodeName?: string;
  peers?: number;
  networkType?: string;
}

export interface AddressInfo {
  address: string;
  balance: number;
  nonce: number;
  tokens: Record<string, number>;
  transactions: Array<{
    tx: Transaction;
    blockIndex: number | null;
    confirmed: boolean;
  }>;
}

export interface WalletKeypair {
  privateKey: string;
  publicKey: string;
  address: string;
}

export function formatCape(microCape: number, maxDecimals = 4): string {
  const val = microCape / CAPE_UNIT;
  return val.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatTokenAmount(raw: number, decimals: number): string {
  const val = raw / Math.pow(10, decimals);
  return val.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: Math.min(4, decimals),
  });
}

export function shortenHash(hash: string, head = 8, tail = 6): string {
  if (!hash || hash.length <= head + tail + 3) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}
