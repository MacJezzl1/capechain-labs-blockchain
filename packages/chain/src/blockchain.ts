import { computeBlockHash, computeMerkleRoot, computeTransactionId } from './crypto.js';
import { createGenesisBlock } from './genesis.js';
import { Mempool } from './mempool.js';
import {
  calculateBlockReward,
  calculateNextDifficulty,
  mineBlockHeader,
} from './pow.js';
import { applyBlockToState, createEmptyState, rebuildStateFromChain } from './state.js';
import {
  DIFFICULTY_ADJUST_INTERVAL,
  HALVING_INTERVAL,
  INITIAL_BLOCK_REWARD,
  INITIAL_DIFFICULTY,
  MAX_TXS_PER_BLOCK,
  TARGET_BLOCK_TIME_MS,
  type AccountState,
  type Block,
  type ChainConfig,
  type ChainState,
  type ChainStats,
  type ForkChoiceResult,
  type TokenDefinition,
  type Transaction,
  type UnsignedTransaction,
  type ValidationResult,
} from './types.js';
import {
  calculateChainWork,
  validateBlock,
  validateChain,
} from './validation.js';

export class CapeChain {
  private blocks: Block[];
  private state: ChainState;
  private mempool: Mempool;
  readonly config: ChainConfig;
  readonly genesisBlock: Block;

  constructor(config: Partial<ChainConfig> = {}, initialBlocks?: Block[]) {
    this.config = {
      targetBlockTimeMs: config.targetBlockTimeMs ?? TARGET_BLOCK_TIME_MS,
      difficultyAdjustInterval:
        config.difficultyAdjustInterval ?? DIFFICULTY_ADJUST_INTERVAL,
      initialDifficulty: config.initialDifficulty ?? INITIAL_DIFFICULTY,
      halvingInterval: config.halvingInterval ?? HALVING_INTERVAL,
      initialBlockReward: config.initialBlockReward ?? INITIAL_BLOCK_REWARD,
    };

    this.genesisBlock = createGenesisBlock(this.config.initialDifficulty);
    this.mempool = new Mempool();

    if (initialBlocks && initialBlocks.length > 0) {
      const check = validateChain(initialBlocks, this.genesisBlock, this.config);
      if (!check.valid || !check.state) {
        throw new Error(`Invalid initial chain: ${check.error}`);
      }
      this.blocks = initialBlocks;
      this.state = check.state;
    } else {
      this.blocks = [this.genesisBlock];
      this.state = createEmptyState();
    }
  }

  getBlocks(): Block[] {
    return this.blocks;
  }

  getLatestBlock(): Block {
    return this.blocks[this.blocks.length - 1];
  }

  getHeight(): number {
    return this.blocks.length - 1;
  }

  getBlockByIndex(index: number): Block | undefined {
    return this.blocks[index];
  }

  getBlockByHash(hash: string): Block | undefined {
    return this.blocks.find((b) => b.hash === hash);
  }

  getNextDifficulty(): number {
    return calculateNextDifficulty(this.blocks, this.config);
  }

  getState(): ChainState {
    return this.state;
  }

  getAccount(address: string): AccountState {
    return (
      this.state.accounts[address] ?? {
        balance: 0,
        nonce: 0,
        tokens: {},
      }
    );
  }

  getBalance(address: string): number {
    return this.getAccount(address).balance;
  }

  getNonce(address: string): number {
    return this.getAccount(address).nonce;
  }

  getToken(tokenId: string): TokenDefinition | undefined {
    return this.state.tokens[tokenId];
  }

  getAllTokens(): TokenDefinition[] {
    return Object.values(this.state.tokens).sort(
      (a, b) => b.createdAtBlock - a.createdAtBlock
    );
  }

  getMempool(): Transaction[] {
    return this.mempool.getAll();
  }

  submitTransaction(tx: Transaction): ValidationResult {
    return this.mempool.addTransaction(tx, this.state);
  }

  /**
   * Build a candidate block template for mining (used by node & browser miner).
   */
  createBlockTemplate(minerAddress: string): {
    index: number;
    timestamp: number;
    prevHash: string;
    merkleRoot: string;
    difficulty: number;
    txs: Transaction[];
  } {
    const prev = this.getLatestBlock();
    const index = prev.index + 1;
    const timestamp = Math.max(Date.now(), prev.timestamp);
    const difficulty = this.getNextDifficulty();
    const selected = this.mempool.selectForBlock(this.state, MAX_TXS_PER_BLOCK);
    const totalFees = selected.reduce((sum, tx) => sum + tx.fee, 0);
    const reward =
      calculateBlockReward(
        index,
        this.config.initialBlockReward,
        this.config.halvingInterval
      ) + totalFees;

    const unsignedCoinbase: UnsignedTransaction = {
      type: 'COINBASE',
      from: 'COINBASE',
      to: minerAddress,
      amount: reward,
      fee: 0,
      nonce: index,
      timestamp,
      publicKey: '',
    };
    const coinbaseTx: Transaction = {
      ...unsignedCoinbase,
      id: computeTransactionId(unsignedCoinbase),
      signature: '',
    };

    const txs = [coinbaseTx, ...selected];
    const merkleRoot = computeMerkleRoot(txs.map((t) => t.id));

    return {
      index,
      timestamp,
      prevHash: prev.hash,
      merkleRoot,
      difficulty,
      txs,
    };
  }

  /**
   * Mine a block synchronously (for Node miner, tests, and seeding).
   */
  mineBlock(minerAddress: string): Block {
    const template = this.createBlockTemplate(minerAddress);
    const { txs, ...baseHeader } = template;
    const { nonce, hash } = mineBlockHeader(baseHeader);
    const block: Block = {
      ...baseHeader,
      nonce,
      hash,
      txs,
    };
    const res = this.addBlock(block);
    if (!res.valid) {
      throw new Error(`Mined invalid block: ${res.error}`);
    }
    return block;
  }

  addBlock(block: Block): ValidationResult {
    const prev = this.getLatestBlock();
    const check = validateBlock(
      block,
      prev,
      this.blocks,
      this.state,
      this.config
    );
    if (!check.valid || !check.nextState) {
      return { valid: false, error: check.error };
    }

    this.blocks.push(block);
    this.state = check.nextState;

    const confirmedIds = new Set(block.txs.map((t) => t.id));
    this.mempool.prune(confirmedIds, this.state);

    return { valid: true };
  }

  /**
   * Longest-valid-chain (highest cumulative PoW work) fork choice with reorg.
   * Re-queues orphaned non-coinbase transactions back into the mempool.
   */
  replaceChain(candidateBlocks: Block[]): ForkChoiceResult {
    const currentWork = calculateChainWork(this.blocks);
    const candidateWork = calculateChainWork(candidateBlocks);

    if (
      candidateWork < currentWork ||
      (candidateWork === currentWork && candidateBlocks.length <= this.blocks.length)
    ) {
      return {
        replaced: false,
        reorgDepth: 0,
        requeuedTxs: 0,
        error: 'Candidate chain does not have strictly greater work/length',
      };
    }

    const validation = validateChain(candidateBlocks, this.genesisBlock, this.config);
    if (!validation.valid || !validation.state) {
      return {
        replaced: false,
        reorgDepth: 0,
        requeuedTxs: 0,
        error: validation.error,
      };
    }

    // Find common ancestor
    let forkIndex = 0;
    const minLen = Math.min(this.blocks.length, candidateBlocks.length);
    while (
      forkIndex < minLen &&
      this.blocks[forkIndex].hash === candidateBlocks[forkIndex].hash
    ) {
      forkIndex++;
    }

    const reorgDepth = this.blocks.length - forkIndex;
    const newChainTxIds = new Set<string>();
    for (const b of candidateBlocks) {
      for (const tx of b.txs) {
        newChainTxIds.add(tx.id);
      }
    }

    // Collect orphaned txs from replaced branch
    const orphanedTxs: Transaction[] = [];
    for (let i = forkIndex; i < this.blocks.length; i++) {
      for (const tx of this.blocks[i].txs) {
        if (tx.type !== 'COINBASE' && !newChainTxIds.has(tx.id)) {
          orphanedTxs.push(tx);
        }
      }
    }

    this.blocks = [...candidateBlocks];
    this.state = validation.state;
    this.mempool.prune(newChainTxIds, this.state);

    let requeuedTxs = 0;
    for (const tx of orphanedTxs) {
      const res = this.mempool.addTransaction(tx, this.state);
      if (res.valid) requeuedTxs++;
    }

    return { replaced: true, reorgDepth, requeuedTxs };
  }

  findTransaction(txId: string): {
    tx: Transaction;
    blockIndex: number | null;
    blockHash: string | null;
    confirmed: boolean;
  } | null {
    for (const block of this.blocks) {
      const found = block.txs.find((t) => t.id === txId);
      if (found) {
        return {
          tx: found,
          blockIndex: block.index,
          blockHash: block.hash,
          confirmed: true,
        };
      }
    }
    const pending = this.mempool.getAll().find((t) => t.id === txId);
    if (pending) {
      return {
        tx: pending,
        blockIndex: null,
        blockHash: null,
        confirmed: false,
      };
    }
    return null;
  }

  getAddressTransactions(address: string): Array<{
    tx: Transaction;
    blockIndex: number | null;
    confirmed: boolean;
  }> {
    const results: Array<{
      tx: Transaction;
      blockIndex: number | null;
      confirmed: boolean;
    }> = [];

    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const block = this.blocks[i];
      for (const tx of block.txs) {
        const payload = tx.payload as { to?: string } | undefined;
        if (tx.from === address || tx.to === address || payload?.to === address) {
          results.push({ tx, blockIndex: block.index, confirmed: true });
        }
      }
    }

    for (const tx of this.mempool.getAll()) {
      const payload = tx.payload as { to?: string } | undefined;
      if (tx.from === address || tx.to === address || payload?.to === address) {
        results.push({ tx, blockIndex: null, confirmed: false });
      }
    }

    return results;
  }

  getStats(): ChainStats {
    const latest = this.getLatestBlock();
    const height = this.getHeight();
    const difficulty = this.getNextDifficulty();

    // Average block time over last 10 blocks
    let avgBlockTimeMs = this.config.targetBlockTimeMs;
    if (height >= 2) {
      const windowStart = Math.max(1, this.blocks.length - 10);
      const span = latest.timestamp - this.blocks[windowStart].timestamp;
      const count = this.blocks.length - 1 - windowStart;
      if (count > 0 && span > 0) {
        avgBlockTimeMs = Math.round(span / count);
      }
    }

    const estimatedHashRate =
      avgBlockTimeMs > 0
        ? Math.round((latest.difficulty * 1000) / avgBlockTimeMs)
        : 0;

    let totalTransactions = 0;
    for (const b of this.blocks) {
      totalTransactions += b.txs.length;
    }

    // TPS over last 10 blocks
    let tps = 0;
    if (height >= 1) {
      const windowStart = Math.max(0, this.blocks.length - 10);
      const recentTxs = this.blocks
        .slice(windowStart)
        .reduce((sum, b) => sum + b.txs.length, 0);
      const elapsedSec = Math.max(
        1,
        (latest.timestamp - this.blocks[windowStart].timestamp) / 1000
      );
      tps = Number((recentTxs / elapsedSec).toFixed(2));
    }

    const nextIndex = height + 1;
    const currentBlockReward = calculateBlockReward(
      nextIndex,
      this.config.initialBlockReward,
      this.config.halvingInterval
    );
    const blocksUntilHalving =
      this.config.halvingInterval - (nextIndex % this.config.halvingInterval);

    return {
      height,
      latestHash: latest.hash,
      difficulty,
      targetBlockTimeMs: this.config.targetBlockTimeMs,
      avgBlockTimeMs,
      estimatedHashRate,
      mempoolSize: this.mempool.size(),
      totalTransactions,
      totalTokens: Object.keys(this.state.tokens).length,
      currentBlockReward,
      blocksUntilHalving,
      tps,
    };
  }

  rebuildState(): void {
    this.state = rebuildStateFromChain(this.blocks);
  }
}

export { computeBlockHash };
