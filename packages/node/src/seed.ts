import {
  CAPE_UNIT,
  CapeChain,
  computeTokenId,
  generateKeypair,
  signTransaction,
} from '@capechain/chain';
import { loadConfig } from './config.js';
import { ChainStorage } from './storage.js';

/**
 * Generates a realistic, cryptographically valid showcase chain with:
 * - Multiple South-African-themed ecosystem actors (ephemeral keys discarded after signing)
 * - 10+ mined PoW blocks
 * - 3 custom CAPE-20 tokens (ZARX, CPTX, SOLR)
 * - Real native transfers, token mints, token transfers, and token burns
 */
export function buildSeedChain(targetBlockTimeMs = 10_000): CapeChain {
  const chain = new CapeChain({ targetBlockTimeMs });

  const treasury = generateKeypair();
  const labs = generateKeypair();
  const stellenbosch = generateKeypair();
  const solarGrid = generateKeypair();

  // Block 1-3: Initial mining rewards
  chain.mineBlock(treasury.address);
  chain.mineBlock(labs.address);
  chain.mineBlock(stellenbosch.address);

  // Block 4: Treasury creates ZARX (Table Mountain Rand) + sends CAPE to solarGrid
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TOKEN_CREATE',
        from: treasury.address,
        to: treasury.address,
        amount: 0,
        fee: 2500,
        nonce: 0,
        timestamp: Date.now(),
        payload: {
          name: 'Table Mountain Rand',
          symbol: 'ZARX',
          initialSupply: 10_000_000,
          decimals: 2,
          mintable: true,
        },
        publicKey: treasury.publicKey,
      },
      treasury.privateKey
    )
  );
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TRANSFER',
        from: treasury.address,
        to: solarGrid.address,
        amount: 15 * CAPE_UNIT,
        fee: 1500,
        nonce: 1,
        timestamp: Date.now(),
        publicKey: treasury.publicKey,
      },
      treasury.privateKey
    )
  );
  chain.mineBlock(labs.address);

  const zarxId = computeTokenId(treasury.address, 0, 'ZARX');

  // Block 5: Labs creates CPTX (CapeTech Compute Credit)
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TOKEN_CREATE',
        from: labs.address,
        to: labs.address,
        amount: 0,
        fee: 3000,
        nonce: 0,
        timestamp: Date.now(),
        payload: {
          name: 'CapeTech Compute',
          symbol: 'CPTX',
          initialSupply: 500_000,
          decimals: 4,
          mintable: true,
        },
        publicKey: labs.publicKey,
      },
      labs.privateKey
    )
  );
  chain.mineBlock(treasury.address);

  // Block 6: SolarGrid creates SOLR (Karoo Solar Credit) + Treasury distributes ZARX
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TOKEN_CREATE',
        from: solarGrid.address,
        to: solarGrid.address,
        amount: 0,
        fee: 2000,
        nonce: 0,
        timestamp: Date.now(),
        payload: {
          name: 'Karoo Solar Credit',
          symbol: 'SOLR',
          initialSupply: 250_000,
          decimals: 2,
          mintable: true,
        },
        publicKey: solarGrid.publicKey,
      },
      solarGrid.privateKey
    )
  );
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TOKEN_TRANSFER',
        from: treasury.address,
        to: stellenbosch.address,
        amount: 0,
        fee: 1200,
        nonce: 2,
        timestamp: Date.now(),
        payload: {
          tokenId: zarxId,
          to: stellenbosch.address,
          amount: 1_250_000,
        },
        publicKey: treasury.publicKey,
      },
      treasury.privateKey
    )
  );
  chain.mineBlock(stellenbosch.address);

  // Block 7: Token mint & burn + native transfer
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TOKEN_MINT',
        from: treasury.address,
        to: treasury.address,
        amount: 0,
        fee: 1000,
        nonce: 3,
        timestamp: Date.now(),
        payload: {
          tokenId: zarxId,
          to: labs.address,
          amount: 500_000,
        },
        publicKey: treasury.publicKey,
      },
      treasury.privateKey
    )
  );
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TOKEN_BURN',
        from: stellenbosch.address,
        to: stellenbosch.address,
        amount: 0,
        fee: 1000,
        nonce: 0,
        timestamp: Date.now(),
        payload: {
          tokenId: zarxId,
          amount: 50_000,
        },
        publicKey: stellenbosch.publicKey,
      },
      stellenbosch.privateKey
    )
  );
  chain.submitTransaction(
    signTransaction(
      {
        type: 'TRANSFER',
        from: labs.address,
        to: stellenbosch.address,
        amount: 12 * CAPE_UNIT,
        fee: 2000,
        nonce: 1,
        timestamp: Date.now(),
        publicKey: labs.publicKey,
      },
      labs.privateKey
    )
  );
  chain.mineBlock(labs.address);

  // Block 8-10: Additional blocks to show difficulty adjustment & healthy chain height
  chain.mineBlock(treasury.address);
  chain.mineBlock(solarGrid.address);
  chain.mineBlock(labs.address);

  return chain;
}

// Run directly via `pnpm --filter @capechain/node seed`
const isDirectRun =
  process.argv[1] && process.argv[1].endsWith('seed.ts') ||
  (process.argv[1] && process.argv[1].endsWith('seed.js'));

if (isDirectRun) {
  const cfg = loadConfig();
  const storage = new ChainStorage(cfg.dataDir);
  const chain = buildSeedChain(cfg.targetBlockTimeMs);
  storage.saveBlocks(chain.getBlocks());
  const stats = chain.getStats();
  console.log(
    `[seed] Seeded CapeChain at ${cfg.dataDir} — height=${stats.height}, txs=${stats.totalTransactions}, tokens=${stats.totalTokens}`
  );
}
