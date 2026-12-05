import { computeBlockHash } from './crypto.js';
import {
  DIFFICULTY_ADJUST_INTERVAL,
  HALVING_INTERVAL,
  INITIAL_BLOCK_REWARD,
  MAX_DIFFICULTY,
  MIN_DIFFICULTY,
  TARGET_BLOCK_TIME_MS,
  type Block,
  type BlockHeader,
  type ChainConfig,
} from './types.js';

// 2^256 - 1
export const MAX_HASH_TARGET = (1n << 256n) - 1n;

export function difficultyToTarget(difficulty: number): bigint {
  const safeDiff = BigInt(Math.max(1, Math.floor(difficulty)));
  return MAX_HASH_TARGET / safeDiff;
}

export function hashMeetsDifficulty(hashHex: string, difficulty: number): boolean {
  if (!/^[0-9a-f]{64}$/.test(hashHex)) return false;
  const hashVal = BigInt('0x' + hashHex);
  return hashVal <= difficultyToTarget(difficulty);
}

export function calculateBlockReward(
  blockIndex: number,
  initialReward = INITIAL_BLOCK_REWARD,
  halvingInterval = HALVING_INTERVAL
): number {
  if (blockIndex <= 0) return 0;
  const halvings = Math.floor(blockIndex / halvingInterval);
  if (halvings >= 32) return 0;
  return Math.floor(initialReward / Math.pow(2, halvings));
}

export function calculateNextDifficulty(
  blocks: Block[],
  config: Partial<ChainConfig> = {}
): number {
  const interval = config.difficultyAdjustInterval ?? DIFFICULTY_ADJUST_INTERVAL;
  const targetTime = config.targetBlockTimeMs ?? TARGET_BLOCK_TIME_MS;
  const latest = blocks[blocks.length - 1];
  if (!latest) {
    return config.initialDifficulty ?? 4096;
  }

  // Only adjust every `interval` blocks (after genesis)
  if (latest.index === 0 || latest.index % interval !== 0) {
    return latest.difficulty;
  }

  const prevAdjustmentBlock = blocks[Math.max(0, blocks.length - interval - 1)];
  const expectedTime = targetTime * interval;
  const actualTime = Math.max(1000, latest.timestamp - prevAdjustmentBlock.timestamp);

  // Clamp adjustment ratio to [0.5x, 2x] per window to prevent wild swings
  const ratio = Math.max(0.5, Math.min(2.0, expectedTime / actualTime));
  const nextDiff = Math.round(latest.difficulty * ratio);

  return Math.max(MIN_DIFFICULTY, Math.min(MAX_DIFFICULTY, nextDiff));
}

export function mineBlockHeader(
  baseHeader: Omit<BlockHeader, 'nonce'>,
  maxIterations = Number.MAX_SAFE_INTEGER
): { nonce: number; hash: string } {
  const target = difficultyToTarget(baseHeader.difficulty);
  for (let nonce = 0; nonce < maxIterations; nonce++) {
    const header: BlockHeader = { ...baseHeader, nonce };
    const hash = computeBlockHash(header);
    if (BigInt('0x' + hash) <= target) {
      return { nonce, hash };
    }
  }
  throw new Error(`Failed to mine block within ${maxIterations} iterations`);
}
