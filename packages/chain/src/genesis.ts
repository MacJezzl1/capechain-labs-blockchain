import { computeBlockHash, computeMerkleRoot } from './crypto.js';
import { INITIAL_DIFFICULTY, type Block } from './types.js';

export const GENESIS_TIMESTAMP = 1767225600000; // 2026-01-01T00:00:00.000Z
export const GENESIS_PREV_HASH = '0'.repeat(64);

export function createGenesisBlock(initialDifficulty = INITIAL_DIFFICULTY): Block {
  const merkleRoot = computeMerkleRoot([]);
  const header = {
    index: 0,
    timestamp: GENESIS_TIMESTAMP,
    prevHash: GENESIS_PREV_HASH,
    merkleRoot,
    nonce: 0,
    difficulty: initialDifficulty,
  };
  return {
    ...header,
    hash: computeBlockHash(header),
    txs: [],
  };
}
