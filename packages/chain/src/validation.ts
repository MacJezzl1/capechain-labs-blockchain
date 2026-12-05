import {
  computeBlockHash,
  computeMerkleRoot,
  computeTokenId,
  isValidAddress,
  verifyTransactionSignature,
} from './crypto.js';
import {
  calculateBlockReward,
  calculateNextDifficulty,
  hashMeetsDifficulty,
} from './pow.js';
import { applyTransactionToState, cloneState, createEmptyState } from './state.js';
import {
  MAX_TXS_PER_BLOCK,
  type Block,
  type ChainConfig,
  type ChainState,
  type TokenBurnPayload,
  type TokenCreatePayload,
  type TokenMintPayload,
  type TokenTransferPayload,
  type Transaction,
  type ValidationResult,
} from './types.js';

function isPositiveSafeInt(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && Number.isSafeInteger(n);
}

function isNonNegativeSafeInt(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && Number.isSafeInteger(n);
}

export function validateTransactionAgainstState(
  tx: Transaction,
  state: ChainState
): ValidationResult {
  if (tx.type === 'COINBASE') {
    return { valid: false, error: 'COINBASE transactions cannot be submitted directly' };
  }

  if (!isValidAddress(tx.from)) {
    return { valid: false, error: 'Invalid sender address' };
  }

  if (!verifyTransactionSignature(tx)) {
    return { valid: false, error: 'Invalid transaction signature or ID' };
  }

  if (!isNonNegativeSafeInt(tx.amount) || !isNonNegativeSafeInt(tx.fee)) {
    return { valid: false, error: 'Amount and fee must be non-negative integers' };
  }

  const account = state.accounts[tx.from] ?? { balance: 0, nonce: 0, tokens: {} };

  if (tx.nonce !== account.nonce) {
    return {
      valid: false,
      error: `Invalid nonce: expected ${account.nonce}, got ${tx.nonce}`,
    };
  }

  const totalNativeCost = tx.amount + tx.fee;
  if (!Number.isSafeInteger(totalNativeCost) || account.balance < totalNativeCost) {
    return {
      valid: false,
      error: `Insufficient CAPE balance: need ${totalNativeCost}, have ${account.balance}`,
    };
  }

  switch (tx.type) {
    case 'TRANSFER': {
      if (!isValidAddress(tx.to)) {
        return { valid: false, error: 'Invalid recipient address' };
      }
      if (tx.amount <= 0) {
        return { valid: false, error: 'Transfer amount must be greater than 0' };
      }
      break;
    }
    case 'TOKEN_CREATE': {
      const p = tx.payload as TokenCreatePayload | undefined;
      if (!p || typeof p.name !== 'string' || typeof p.symbol !== 'string') {
        return { valid: false, error: 'Missing token name or symbol' };
      }
      const name = p.name.trim();
      const symbol = p.symbol.trim().toUpperCase();
      if (name.length < 2 || name.length > 32) {
        return { valid: false, error: 'Token name must be 2–32 characters' };
      }
      if (!/^[A-Z0-9]{2,10}$/.test(symbol)) {
        return { valid: false, error: 'Token symbol must be 2–10 alphanumeric chars' };
      }
      if (!Number.isInteger(p.decimals) || p.decimals < 0 || p.decimals > 9) {
        return { valid: false, error: 'Token decimals must be between 0 and 9' };
      }
      if (!isPositiveSafeInt(p.initialSupply)) {
        return { valid: false, error: 'Initial supply must be a positive integer' };
      }
      const tokenId = computeTokenId(tx.from, tx.nonce, symbol);
      if (state.tokens[tokenId]) {
        return { valid: false, error: 'Token ID already exists' };
      }
      break;
    }
    case 'TOKEN_MINT': {
      const p = tx.payload as TokenMintPayload | undefined;
      if (!p || !state.tokens[p.tokenId]) {
        return { valid: false, error: 'Token not found' };
      }
      const token = state.tokens[p.tokenId];
      if (!token.mintable) {
        return { valid: false, error: 'Token is not mintable' };
      }
      if (token.creator !== tx.from) {
        return { valid: false, error: 'Only token creator can mint' };
      }
      if (!isValidAddress(p.to) || !isPositiveSafeInt(p.amount)) {
        return { valid: false, error: 'Invalid mint recipient or amount' };
      }
      if (!Number.isSafeInteger(token.totalSupply + p.amount)) {
        return { valid: false, error: 'Mint would overflow total supply' };
      }
      break;
    }
    case 'TOKEN_TRANSFER': {
      const p = tx.payload as TokenTransferPayload | undefined;
      if (!p || !state.tokens[p.tokenId]) {
        return { valid: false, error: 'Token not found' };
      }
      if (!isValidAddress(p.to) || !isPositiveSafeInt(p.amount)) {
        return { valid: false, error: 'Invalid token transfer recipient or amount' };
      }
      const tokenBal = account.tokens[p.tokenId] ?? 0;
      if (tokenBal < p.amount) {
        return {
          valid: false,
          error: `Insufficient token balance: need ${p.amount}, have ${tokenBal}`,
        };
      }
      break;
    }
    case 'TOKEN_BURN': {
      const p = tx.payload as TokenBurnPayload | undefined;
      if (!p || !state.tokens[p.tokenId]) {
        return { valid: false, error: 'Token not found' };
      }
      if (!isPositiveSafeInt(p.amount)) {
        return { valid: false, error: 'Burn amount must be a positive integer' };
      }
      const tokenBal = account.tokens[p.tokenId] ?? 0;
      if (tokenBal < p.amount) {
        return {
          valid: false,
          error: `Insufficient token balance to burn: need ${p.amount}, have ${tokenBal}`,
        };
      }
      break;
    }
    default:
      return { valid: false, error: `Unsupported transaction type: ${String(tx.type)}` };
  }

  return { valid: true };
}

export function validateBlock(
  block: Block,
  prevBlock: Block,
  chainPrefix: Block[],
  stateBeforeBlock: ChainState,
  config: Partial<ChainConfig> = {}
): { valid: boolean; error?: string; nextState?: ChainState } {
  if (block.index !== prevBlock.index + 1) {
    return {
      valid: false,
      error: `Invalid block index: expected ${prevBlock.index + 1}, got ${block.index}`,
    };
  }

  if (block.prevHash !== prevBlock.hash) {
    return { valid: false, error: 'Invalid prevHash' };
  }

  if (block.timestamp < prevBlock.timestamp) {
    return { valid: false, error: 'Block timestamp cannot precede previous block' };
  }

  // Allow up to 2 minutes of clock drift into the future
  if (block.timestamp > Date.now() + 120_000) {
    return { valid: false, error: 'Block timestamp too far in the future' };
  }

  const expectedDifficulty = calculateNextDifficulty(chainPrefix, config);
  if (block.difficulty !== expectedDifficulty) {
    return {
      valid: false,
      error: `Invalid difficulty: expected ${expectedDifficulty}, got ${block.difficulty}`,
    };
  }

  if (block.txs.length === 0 || block.txs.length > MAX_TXS_PER_BLOCK + 1) {
    return { valid: false, error: 'Block must contain coinbase and within tx limit' };
  }

  const expectedMerkle = computeMerkleRoot(block.txs.map((t) => t.id));
  if (block.merkleRoot !== expectedMerkle) {
    return { valid: false, error: 'Invalid merkleRoot' };
  }

  const expectedHash = computeBlockHash(block);
  if (block.hash !== expectedHash) {
    return { valid: false, error: 'Invalid block hash' };
  }

  if (!hashMeetsDifficulty(block.hash, block.difficulty)) {
    return { valid: false, error: 'Block hash does not meet PoW difficulty target' };
  }

  const [coinbase, ...regularTxs] = block.txs;
  if (!coinbase || coinbase.type !== 'COINBASE') {
    return { valid: false, error: 'First transaction must be COINBASE' };
  }
  if (!isValidAddress(coinbase.to)) {
    return { valid: false, error: 'Invalid coinbase miner address' };
  }

  const workingState = cloneState(stateBeforeBlock);
  let totalFees = 0;
  const seenTxIds = new Set<string>();

  for (const tx of regularTxs) {
    if (seenTxIds.has(tx.id)) {
      return { valid: false, error: `Duplicate tx in block: ${tx.id}` };
    }
    seenTxIds.add(tx.id);

    const txCheck = validateTransactionAgainstState(tx, workingState);
    if (!txCheck.valid) {
      return { valid: false, error: `Invalid tx ${tx.id}: ${txCheck.error}` };
    }
    totalFees += tx.fee;
    applyTransactionToState(tx, workingState, block.index, block.timestamp);
  }

  const expectedReward =
    calculateBlockReward(
      block.index,
      config.initialBlockReward,
      config.halvingInterval
    ) + totalFees;

  if (coinbase.amount !== expectedReward) {
    return {
      valid: false,
      error: `Invalid coinbase reward: expected ${expectedReward}, got ${coinbase.amount}`,
    };
  }

  applyTransactionToState(coinbase, workingState, block.index, block.timestamp);
  return { valid: true, nextState: workingState };
}

export function validateChain(
  blocks: Block[],
  genesisBlock: Block,
  config: Partial<ChainConfig> = {}
): { valid: boolean; error?: string; state?: ChainState } {
  if (blocks.length === 0) {
    return { valid: false, error: 'Chain cannot be empty' };
  }
  if (blocks[0].hash !== genesisBlock.hash || blocks[0].index !== 0) {
    return { valid: false, error: 'Genesis block mismatch' };
  }

  let state = createEmptyState();
  for (let i = 1; i < blocks.length; i++) {
    const res = validateBlock(
      blocks[i],
      blocks[i - 1],
      blocks.slice(0, i),
      state,
      config
    );
    if (!res.valid || !res.nextState) {
      return { valid: false, error: `Block #${i}: ${res.error}` };
    }
    state = res.nextState;
  }

  return { valid: true, state };
}

export function calculateChainWork(blocks: Block[]): bigint {
  return blocks.reduce((acc, b) => acc + BigInt(b.difficulty), 0n);
}
