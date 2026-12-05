import { describe, expect, it } from 'vitest';
import {
  CAPE_UNIT,
  CapeChain,
  calculateBlockReward,
  computeBlockHash,
  computeMerkleRoot,
  computeTokenId,
  generateKeypair,
  hashMeetsDifficulty,
  keypairFromPrivateKey,
  sha256Hex,
  signTransaction,
  verifyTransactionSignature,
} from '../index.js';

function makeSignedTx(
  signer: ReturnType<typeof generateKeypair>,
  overrides: {
    type: 'TRANSFER' | 'TOKEN_CREATE' | 'TOKEN_MINT' | 'TOKEN_TRANSFER' | 'TOKEN_BURN';
    to?: string;
    amount?: number;
    fee?: number;
    nonce: number;
    payload?: any;
  }
) {
  return signTransaction(
    {
      type: overrides.type,
      from: signer.address,
      to: overrides.to ?? signer.address,
      amount: overrides.amount ?? 0,
      fee: overrides.fee ?? 1000,
      nonce: overrides.nonce,
      timestamp: Date.now(),
      payload: overrides.payload,
      publicKey: signer.publicKey,
    },
    signer.privateKey
  );
}

describe('CapeChain Core Crypto & Hashing', () => {
  it('computes deterministic SHA-256 and Merkle roots', () => {
    expect(sha256Hex('capechain')).toHaveLength(64);
    const emptyRoot = computeMerkleRoot([]);
    expect(emptyRoot).toBe(computeMerkleRoot([]));

    const r1 = computeMerkleRoot(['aaa', 'bbb', 'ccc']);
    const r2 = computeMerkleRoot(['aaa', 'bbb', 'ccc']);
    const r3 = computeMerkleRoot(['aaa', 'bbb', 'ddd']);
    expect(r1).toBe(r2);
    expect(r1).not.toBe(r3);
  });

  it('generates Ed25519 keypairs, signs txs, and detects tampering', () => {
    const alice = generateKeypair();
    const bob = generateKeypair();

    expect(alice.address).toMatch(/^cape1[0-9a-f]{40}$/);
    const restored = keypairFromPrivateKey(alice.privateKey);
    expect(restored.address).toBe(alice.address);

    const tx = makeSignedTx(alice, {
      type: 'TRANSFER',
      to: bob.address,
      amount: 5 * CAPE_UNIT,
      nonce: 0,
    });

    expect(verifyTransactionSignature(tx)).toBe(true);

    // Tamper amount
    const tampered = { ...tx, amount: 999 * CAPE_UNIT };
    expect(verifyTransactionSignature(tampered)).toBe(false);
  });
});

describe('CapeChain Validation, Mempool & Mining', () => {
  it('mines blocks, enforces difficulty, and applies halving', () => {
    const chain = new CapeChain({
      initialDifficulty: 256,
      halvingInterval: 3,
      initialBlockReward: 50 * CAPE_UNIT,
    });
    const miner = generateKeypair();

    const b1 = chain.mineBlock(miner.address);
    expect(b1.index).toBe(1);
    expect(hashMeetsDifficulty(b1.hash, b1.difficulty)).toBe(true);
    expect(computeBlockHash(b1)).toBe(b1.hash);
    expect(chain.getBalance(miner.address)).toBe(50 * CAPE_UNIT);

    chain.mineBlock(miner.address);
    expect(chain.getBalance(miner.address)).toBe(100 * CAPE_UNIT);

    // Block 3 hits halvingInterval = 3 -> reward halves to 25 CAPE
    expect(calculateBlockReward(3, 50 * CAPE_UNIT, 3)).toBe(25 * CAPE_UNIT);
    chain.mineBlock(miner.address);
    expect(chain.getBalance(miner.address)).toBe(125 * CAPE_UNIT);
  });

  it('prevents replay attacks, double-spends, and insufficient balances', () => {
    const chain = new CapeChain({ initialDifficulty: 256 });
    const alice = generateKeypair();
    const bob = generateKeypair();

    // Fund alice via mining 1 block (50 CAPE)
    chain.mineBlock(alice.address);

    // Valid tx nonce 0
    const tx0 = makeSignedTx(alice, {
      type: 'TRANSFER',
      to: bob.address,
      amount: 10 * CAPE_UNIT,
      fee: 1000,
      nonce: 0,
    });
    expect(chain.submitTransaction(tx0).valid).toBe(true);

    // Double-spend attempt with same nonce 0 in mempool
    const doubleSpend = makeSignedTx(alice, {
      type: 'TRANSFER',
      to: bob.address,
      amount: 20 * CAPE_UNIT,
      fee: 5000,
      nonce: 0,
    });
    const dsRes = chain.submitTransaction(doubleSpend);
    expect(dsRes.valid).toBe(false);

    // Overspend attempt with nonce 1
    const overspend = makeSignedTx(alice, {
      type: 'TRANSFER',
      to: bob.address,
      amount: 100 * CAPE_UNIT,
      fee: 1000,
      nonce: 1,
    });
    expect(chain.submitTransaction(overspend).valid).toBe(false);

    // Mine block to confirm tx0
    chain.mineBlock(bob.address);
    expect(chain.getBalance(bob.address)).toBe(50 * CAPE_UNIT + 10 * CAPE_UNIT + 1000);
    expect(chain.getNonce(alice.address)).toBe(1);

    // Replay tx0 after confirmation must fail
    expect(chain.submitTransaction(tx0).valid).toBe(false);
  });

  it('orders mempool transactions by fee priority', () => {
    const chain = new CapeChain({ initialDifficulty: 256 });
    const alice = generateKeypair();
    const bob = generateKeypair();
    const carol = generateKeypair();

    chain.mineBlock(alice.address);
    chain.mineBlock(bob.address);

    const lowFee = makeSignedTx(alice, {
      type: 'TRANSFER',
      to: carol.address,
      amount: CAPE_UNIT,
      fee: 100,
      nonce: 0,
    });
    const highFee = makeSignedTx(bob, {
      type: 'TRANSFER',
      to: carol.address,
      amount: CAPE_UNIT,
      fee: 50_000,
      nonce: 0,
    });

    chain.submitTransaction(lowFee);
    chain.submitTransaction(highFee);

    const mempool = chain.getMempool();
    expect(mempool[0].id).toBe(highFee.id);
    expect(mempool[1].id).toBe(lowFee.id);
  });
});

describe('CapeChain Fork Choice & Reorg', () => {
  it('reorganizes to longer valid chain and requeues orphaned transactions', () => {
    const cfg = { initialDifficulty: 256 };
    const nodeA = new CapeChain(cfg);
    const nodeB = new CapeChain(cfg);

    const minerA = generateKeypair();
    const minerB = generateKeypair();
    const user = generateKeypair();

    // Shared block 1
    const b1 = nodeA.mineBlock(minerA.address);
    expect(nodeB.addBlock(b1).valid).toBe(true);

    // Node A mines 1 block with a tx from minerA -> user
    const tx = makeSignedTx(minerA, {
      type: 'TRANSFER',
      to: user.address,
      amount: 5 * CAPE_UNIT,
      fee: 1000,
      nonce: 0,
    });
    expect(nodeA.submitTransaction(tx).valid).toBe(true);
    nodeA.mineBlock(minerA.address);
    expect(nodeA.getHeight()).toBe(2);
    expect(nodeA.getBalance(user.address)).toBe(5 * CAPE_UNIT);

    // Node B mines 2 blocks on its fork -> longer chain!
    nodeB.mineBlock(minerB.address);
    nodeB.mineBlock(minerB.address);
    expect(nodeB.getHeight()).toBe(3);

    // Node A receives Node B's longer chain -> reorgs and requeues tx!
    const reorg = nodeA.replaceChain(nodeB.getBlocks());
    expect(reorg.replaced).toBe(true);
    expect(reorg.reorgDepth).toBe(1);
    expect(reorg.requeuedTxs).toBe(1);
    expect(nodeA.getHeight()).toBe(3);
    expect(nodeA.getMempool().some((t) => t.id === tx.id)).toBe(true);
  });
});

describe('CapeChain Custom Token Standard (CAPE-20)', () => {
  it('supports token create, mint, transfer, burn, and creator-only minting', () => {
    const chain = new CapeChain({ initialDifficulty: 256 });
    const founder = generateKeypair();
    const investor = generateKeypair();

    chain.mineBlock(founder.address);

    // 1. Create token
    const createTx = makeSignedTx(founder, {
      type: 'TOKEN_CREATE',
      nonce: 0,
      fee: 1000,
      payload: {
        name: 'Table Mountain Rand',
        symbol: 'ZARX',
        initialSupply: 1_000_000,
        decimals: 2,
        mintable: true,
      },
    });
    expect(chain.submitTransaction(createTx).valid).toBe(true);
    chain.mineBlock(founder.address);

    const tokenId = computeTokenId(founder.address, 0, 'ZARX');
    const token = chain.getToken(tokenId);
    expect(token).toBeDefined();
    expect(token?.symbol).toBe('ZARX');
    expect(token?.totalSupply).toBe(1_000_000);
    expect(chain.getAccount(founder.address).tokens[tokenId]).toBe(1_000_000);

    // 2. Non-creator cannot mint
    const badMint = makeSignedTx(investor, {
      type: 'TOKEN_MINT',
      nonce: 0,
      fee: 0,
      payload: { tokenId, to: investor.address, amount: 500 },
    });
    // Even if investor has CAPE, creator check must reject
    chain.mineBlock(investor.address);
    expect(chain.submitTransaction(badMint).valid).toBe(false);

    // 3. Creator mints to investor & transfers
    const mintTx = makeSignedTx(founder, {
      type: 'TOKEN_MINT',
      nonce: 1,
      fee: 1000,
      payload: { tokenId, to: investor.address, amount: 250_000 },
    });
    const transferTx = makeSignedTx(founder, {
      type: 'TOKEN_TRANSFER',
      nonce: 2,
      fee: 1000,
      payload: { tokenId, to: investor.address, amount: 100_000 },
    });
    expect(chain.submitTransaction(mintTx).valid).toBe(true);
    expect(chain.submitTransaction(transferTx).valid).toBe(true);
    chain.mineBlock(founder.address);

    expect(chain.getToken(tokenId)?.totalSupply).toBe(1_250_000);
    expect(chain.getAccount(founder.address).tokens[tokenId]).toBe(900_000);
    expect(chain.getAccount(investor.address).tokens[tokenId]).toBe(350_000);

    // 4. Investor burns 50_000 tokens
    const burnTx = makeSignedTx(investor, {
      type: 'TOKEN_BURN',
      nonce: 0,
      fee: 1000,
      payload: { tokenId, amount: 50_000 },
    });
    expect(chain.submitTransaction(burnTx).valid).toBe(true);
    chain.mineBlock(founder.address);

    expect(chain.getAccount(investor.address).tokens[tokenId]).toBe(300_000);
    expect(chain.getToken(tokenId)?.totalSupply).toBe(1_200_000);
  });
});
