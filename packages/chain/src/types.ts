export const CAPE_DECIMALS = 6;
export const CAPE_UNIT = 1_000_000; // 1 CAPE = 1,000,000 microCAPE
export const INITIAL_BLOCK_REWARD = 50 * CAPE_UNIT; // 50 CAPE
export const HALVING_INTERVAL = 100; // Halves every 100 blocks (showcase-friendly)
export const TARGET_BLOCK_TIME_MS = 10_000; // ~10s target block time
export const DIFFICULTY_ADJUST_INTERVAL = 5; // Adjust every 5 blocks
export const INITIAL_DIFFICULTY = 4096; // Fast enough for instant interactive demo, real SHA-256 PoW
export const MIN_DIFFICULTY = 256;
export const MAX_DIFFICULTY = 1_000_000_000;
export const MAX_TXS_PER_BLOCK = 100;

export type TransactionType =
  | 'COINBASE'
  | 'TRANSFER'
  | 'TOKEN_CREATE'
  | 'TOKEN_MINT'
  | 'TOKEN_TRANSFER'
  | 'TOKEN_BURN';

export interface TokenCreatePayload {
  name: string;
  symbol: string;
  initialSupply: number; // In token smallest units (or whole units * 10^decimals)
  decimals: number;
  mintable?: boolean;
}

export interface TokenMintPayload {
  tokenId: string;
  to: string;
  amount: number;
}

export interface TokenTransferPayload {
  tokenId: string;
  to: string;
  amount: number;
}

export interface TokenBurnPayload {
  tokenId: string;
  amount: number;
}

export type TransactionPayload =
  | TokenCreatePayload
  | TokenMintPayload
  | TokenTransferPayload
  | TokenBurnPayload;

export interface UnsignedTransaction {
  type: TransactionType;
  from: string;
  to: string;
  amount: number; // Native CAPE amount (in microCAPE)
  fee: number; // Fee in microCAPE
  nonce: number;
  timestamp: number;
  payload?: TransactionPayload;
  publicKey: string; // Hex-encoded Ed25519 public key (empty string for COINBASE)
}

export interface Transaction extends UnsignedTransaction {
  id: string; // SHA-256 hash of canonical unsigned payload
  signature: string; // Hex-encoded Ed25519 signature (empty string for COINBASE)
}

export interface BlockHeader {
  index: number;
  timestamp: number;
  prevHash: string;
  merkleRoot: string;
  nonce: number;
  difficulty: number;
}

export interface Block extends BlockHeader {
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

export interface AccountState {
  balance: number; // Native CAPE in microCAPE
  nonce: number; // Next expected transaction nonce
  tokens: Record<string, number>; // tokenId -> balance
}

export interface ChainState {
  accounts: Record<string, AccountState>;
  tokens: Record<string, TokenDefinition>;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface ForkChoiceResult {
  replaced: boolean;
  reorgDepth: number;
  requeuedTxs: number;
  error?: string;
}

export interface Keypair {
  privateKey: string; // 64 hex chars (32 bytes)
  publicKey: string; // 64 hex chars (32 bytes)
  address: string; // cape1 + 40 hex chars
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
}

export interface ChainConfig {
  targetBlockTimeMs: number;
  difficultyAdjustInterval: number;
  initialDifficulty: number;
  halvingInterval: number;
  initialBlockReward: number;
}
