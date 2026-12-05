import { applyTransactionToState, cloneState } from './state.js';
import type { ChainState, Transaction, ValidationResult } from './types.js';
import { validateTransactionAgainstState } from './validation.js';

export class Mempool {
  private txs: Map<string, Transaction> = new Map();

  size(): number {
    return this.txs.size;
  }

  has(txId: string): boolean {
    return this.txs.has(txId);
  }

  getAll(): Transaction[] {
    return [...this.txs.values()].sort((a, b) => {
      if (b.fee !== a.fee) return b.fee - a.fee;
      return a.timestamp - b.timestamp;
    });
  }

  /**
   * Build the speculative state by applying all currently queued mempool txs
   * in (from, nonce) order on top of the confirmed chain state.
   */
  private buildPendingState(confirmedState: ChainState): ChainState {
    const working = cloneState(confirmedState);
    const ordered = [...this.txs.values()].sort((a, b) => a.nonce - b.nonce);
    for (const tx of ordered) {
      const check = validateTransactionAgainstState(tx, working);
      if (check.valid) {
        applyTransactionToState(tx, working, 0, tx.timestamp);
      }
    }
    return working;
  }

  addTransaction(tx: Transaction, confirmedState: ChainState): ValidationResult {
    if (this.txs.has(tx.id)) {
      return { valid: false, error: 'Transaction already in mempool' };
    }

    // Prevent double-spend / nonce reuse in mempool
    for (const existing of this.txs.values()) {
      if (existing.from === tx.from && existing.nonce === tx.nonce) {
        return {
          valid: false,
          error: `Nonce ${tx.nonce} already pending in mempool for ${tx.from}`,
        };
      }
    }

    const pendingState = this.buildPendingState(confirmedState);
    const check = validateTransactionAgainstState(tx, pendingState);
    if (!check.valid) {
      return check;
    }

    this.txs.set(tx.id, tx);
    return { valid: true };
  }

  /**
   * Select up to `limit` valid transactions prioritized by fee (and ordered by
   * nonce per sender so sequential txs from the same account remain valid).
   */
  selectForBlock(confirmedState: ChainState, limit: number): Transaction[] {
    const working = cloneState(confirmedState);
    const selected: Transaction[] = [];
    const remaining = this.getAll();

    // Multi-pass selection so lower-nonce txs from same sender can unlock higher-fee higher-nonce txs
    let progress = true;
    while (progress && selected.length < limit) {
      progress = false;
      for (let i = 0; i < remaining.length; i++) {
        const tx = remaining[i];
        if (!tx) continue;
        const check = validateTransactionAgainstState(tx, working);
        if (check.valid) {
          applyTransactionToState(tx, working, 0, tx.timestamp);
          selected.push(tx);
          remaining.splice(i, 1);
          progress = true;
          break; // Restart from highest-fee eligible tx
        }
      }
    }

    return selected;
  }

  /**
   * Remove confirmed transactions and any transactions that are no longer valid
   * against the new confirmed state.
   */
  prune(confirmedTxIds: Set<string>, confirmedState: ChainState): void {
    for (const id of confirmedTxIds) {
      this.txs.delete(id);
    }
    // Re-validate remaining txs sequentially
    const remaining = [...this.txs.values()].sort((a, b) => a.nonce - b.nonce);
    this.txs.clear();
    const working = cloneState(confirmedState);
    for (const tx of remaining) {
      const check = validateTransactionAgainstState(tx, working);
      if (check.valid) {
        applyTransactionToState(tx, working, 0, tx.timestamp);
        this.txs.set(tx.id, tx);
      }
    }
  }

  clear(): void {
    this.txs.clear();
  }
}
