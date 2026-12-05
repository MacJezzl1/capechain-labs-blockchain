import { computeTokenId } from './crypto.js';
import type {
  AccountState,
  Block,
  ChainState,
  TokenBurnPayload,
  TokenCreatePayload,
  TokenMintPayload,
  TokenTransferPayload,
  Transaction,
} from './types.js';

export function createEmptyState(): ChainState {
  return {
    accounts: {},
    tokens: {},
  };
}

export function cloneState(state: ChainState): ChainState {
  const accounts: Record<string, AccountState> = {};
  for (const [addr, acc] of Object.entries(state.accounts)) {
    accounts[addr] = {
      balance: acc.balance,
      nonce: acc.nonce,
      tokens: { ...acc.tokens },
    };
  }
  const tokens: ChainState['tokens'] = {};
  for (const [id, tok] of Object.entries(state.tokens)) {
    tokens[id] = { ...tok };
  }
  return { accounts, tokens };
}

export function getOrCreateAccount(state: ChainState, address: string): AccountState {
  if (!state.accounts[address]) {
    state.accounts[address] = {
      balance: 0,
      nonce: 0,
      tokens: {},
    };
  }
  return state.accounts[address];
}

export function applyTransactionToState(
  tx: Transaction,
  state: ChainState,
  blockIndex: number,
  blockTimestamp: number
): void {
  if (tx.type === 'COINBASE') {
    const miner = getOrCreateAccount(state, tx.to);
    miner.balance += tx.amount;
    return;
  }

  const sender = getOrCreateAccount(state, tx.from);
  sender.balance -= tx.amount + tx.fee;
  sender.nonce += 1;

  switch (tx.type) {
    case 'TRANSFER': {
      const recipient = getOrCreateAccount(state, tx.to);
      recipient.balance += tx.amount;
      break;
    }
    case 'TOKEN_CREATE': {
      const payload = tx.payload as TokenCreatePayload;
      const tokenId = computeTokenId(tx.from, tx.nonce, payload.symbol);
      state.tokens[tokenId] = {
        id: tokenId,
        name: payload.name.trim(),
        symbol: payload.symbol.trim().toUpperCase(),
        decimals: payload.decimals,
        totalSupply: payload.initialSupply,
        creator: tx.from,
        mintable: payload.mintable ?? true,
        createdAtBlock: blockIndex,
        createdAtTimestamp: blockTimestamp,
      };
      if (payload.initialSupply > 0) {
        sender.tokens[tokenId] = (sender.tokens[tokenId] ?? 0) + payload.initialSupply;
      }
      break;
    }
    case 'TOKEN_MINT': {
      const payload = tx.payload as TokenMintPayload;
      const token = state.tokens[payload.tokenId];
      token.totalSupply += payload.amount;
      const recipient = getOrCreateAccount(state, payload.to);
      recipient.tokens[payload.tokenId] =
        (recipient.tokens[payload.tokenId] ?? 0) + payload.amount;
      break;
    }
    case 'TOKEN_TRANSFER': {
      const payload = tx.payload as TokenTransferPayload;
      sender.tokens[payload.tokenId] =
        (sender.tokens[payload.tokenId] ?? 0) - payload.amount;
      const recipient = getOrCreateAccount(state, payload.to);
      recipient.tokens[payload.tokenId] =
        (recipient.tokens[payload.tokenId] ?? 0) + payload.amount;
      break;
    }
    case 'TOKEN_BURN': {
      const payload = tx.payload as TokenBurnPayload;
      sender.tokens[payload.tokenId] =
        (sender.tokens[payload.tokenId] ?? 0) - payload.amount;
      const token = state.tokens[payload.tokenId];
      token.totalSupply -= payload.amount;
      break;
    }
  }
}

export function applyBlockToState(block: Block, state: ChainState): void {
  for (const tx of block.txs) {
    applyTransactionToState(tx, state, block.index, block.timestamp);
  }
}

export function rebuildStateFromChain(blocks: Block[]): ChainState {
  const state = createEmptyState();
  for (const block of blocks) {
    applyBlockToState(block, state);
  }
  return state;
}
