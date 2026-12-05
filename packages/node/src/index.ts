import { CapeChain } from '@capechain/chain';
import { createApiServer } from './api.js';
import { loadConfig } from './config.js';
import { P2PNetwork } from './p2p.js';
import { buildSeedChain } from './seed.js';
import { ChainStorage } from './storage.js';

function main() {
  const config = loadConfig();
  const storage = new ChainStorage(config.dataDir);

  let chain: CapeChain;
  const savedBlocks = storage.loadBlocks();
  if (savedBlocks) {
    chain = new CapeChain(
      { targetBlockTimeMs: config.targetBlockTimeMs },
      savedBlocks
    );
    console.log(
      `[node] Loaded persisted chain (${savedBlocks.length} blocks) from ${config.dataDir}`
    );
  } else {
    chain = buildSeedChain(config.targetBlockTimeMs);
    storage.saveBlocks(chain.getBlocks());
    console.log(
      `[node] No existing chain found — seeded showcase chain (height=${chain.getHeight()})`
    );
  }

  let broadcastRef: (event: string, data: unknown) => void = () => {};

  const p2p = new P2PNetwork({
    chain,
    storage,
    nodeName: config.nodeName,
    p2pPort: config.p2pPort,
    onEvent: (event, data) => broadcastRef(event, data),
  });

  const { server, broadcastEvent } = createApiServer({
    chain,
    storage,
    p2p,
    config,
  });
  broadcastRef = broadcastEvent;

  server.listen(config.port, () => {
    console.log(
      `[node] ${config.nodeName} HTTP+WS API listening on http://localhost:${config.port}`
    );
    console.log(
      `[node] P2P listening on ws://localhost:${config.p2pPort} and ws://localhost:${config.port}/p2p`
    );
    if (config.peers.length > 0) {
      console.log(`[node] Connecting to peers: ${config.peers.join(', ')}`);
      p2p.connectToPeers(config.peers);
    }
  });

  let autoMineTimer: NodeJS.Timeout | null = null;
  if (config.autoMine) {
    console.log(`[node] Auto-mining enabled (target ~${config.targetBlockTimeMs}ms)`);
    autoMineTimer = setInterval(() => {
      const block = chain.mineBlock(config.minerAddress);
      storage.saveBlocks(chain.getBlocks());
      p2p.broadcastBlock(block);
      broadcastEvent('block:new', { block, stats: chain.getStats() });
    }, config.targetBlockTimeMs);
  }

  const shutdown = () => {
    if (autoMineTimer) clearInterval(autoMineTimer);
    p2p.close();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
