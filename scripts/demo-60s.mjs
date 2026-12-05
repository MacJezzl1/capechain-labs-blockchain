/**
 * CapeChain 60-Second Live Showcase Script
 * Run against a live node: `node scripts/demo-60s.mjs`
 */
import {
  CAPE_UNIT,
  computeTokenId,
  generateKeypair,
  signTransaction,
} from '../packages/chain/dist/index.js';

const API = process.env.CAPECHAIN_API ?? 'http://localhost:4000';

async function req(path, method = 'GET', body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path} failed: ${data.error ?? res.status}`);
  return data;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('=== CapeChain 60-Second Live Investor Demo ===\n');

  const stats0 = await req('/api/stats');
  console.log(`[1/6] Connected to ${stats0.nodeName} | Height: #${stats0.height} | Tokens: ${stats0.totalTokens}`);

  // Create 2 client-side Ed25519 wallets
  const alice = generateKeypair();
  const bob = generateKeypair();
  console.log(`[2/6] Generated Ed25519 Wallets:\n      Alice: ${alice.address}\n      Bob:   ${bob.address}`);

  // Mine 1 block to fund Alice
  const mined1 = await req('/api/mine', 'POST', { minerAddress: alice.address });
  console.log(`[3/6] Mined Block #${mined1.block.index} (nonce=${mined1.block.nonce}) -> Alice credited 50 CAPE`);
  await pause(800);

  // Alice sends 12.5 CAPE to Bob
  const transferTx = signTransaction(
    {
      type: 'TRANSFER',
      from: alice.address,
      to: bob.address,
      amount: Math.round(12.5 * CAPE_UNIT),
      fee: 1500,
      nonce: 0,
      timestamp: Date.now(),
      publicKey: alice.publicKey,
    },
    alice.privateKey
  );
  await req('/api/tx', 'POST', transferTx);
  console.log(`[4/6] Broadcast signed TRANSFER tx (${transferTx.id.slice(0, 12)}...) to mempool`);

  // Alice launches a custom CAPE-20 token: CAPEV
  const createTokenTx = signTransaction(
    {
      type: 'TOKEN_CREATE',
      from: alice.address,
      to: alice.address,
      amount: 0,
      fee: 2000,
      nonce: 1,
      timestamp: Date.now(),
      payload: {
        name: 'Cape Venture Token',
        symbol: 'CAPEV',
        initialSupply: 1_000_000,
        decimals: 2,
        mintable: true,
      },
      publicKey: alice.publicKey,
    },
    alice.privateKey
  );
  await req('/api/tx', 'POST', createTokenTx);
  console.log(`[5/6] Broadcast TOKEN_CREATE (CAPEV) to mempool`);

  // Mine block to confirm both transactions
  const mined2 = await req('/api/mine', 'POST', { minerAddress: alice.address });
  const tokenId = computeTokenId(alice.address, 1, 'CAPEV');
  const bobInfo = await req(`/api/address/${bob.address}`);
  console.log(`[6/6] Mined Block #${mined2.block.index} confirming ${mined2.block.txs.length} txs!`);
  console.log(`      Bob CAPE Balance: ${bobInfo.balance / CAPE_UNIT} CAPE`);
  console.log(`      New Token ID:     ${tokenId} (CAPEV)`);
  console.log('\nDemo complete! Open http://localhost:3000 to inspect on the 3D Explorer.');
}

main().catch((err) => {
  console.error('Demo error:', err.message);
  process.exit(1);
});
