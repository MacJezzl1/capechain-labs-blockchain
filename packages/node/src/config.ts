import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface NodeConfig {
  port: number;
  p2pPort: number;
  nodeName: string;
  dataDir: string;
  peers: string[];
  minerAddress: string;
  autoMine: boolean;
  targetBlockTimeMs: number;
  corsOrigin: string;
}

export function loadConfig(): NodeConfig {
  const peersRaw = process.env.PEERS ?? '';
  const peers = peersRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    port: Number(process.env.PORT ?? 4000),
    p2pPort: Number(process.env.P2P_PORT ?? 6001),
    nodeName: process.env.NODE_NAME ?? 'cape-node-1',
    dataDir: path.resolve(process.cwd(), process.env.DATA_DIR ?? './data/node-1'),
    peers,
    minerAddress:
      process.env.MINER_ADDRESS ||
      'cape10000000000000000000000000000000000000001',
    autoMine: process.env.AUTO_MINE === 'true',
    targetBlockTimeMs: Number(process.env.TARGET_BLOCK_TIME_MS ?? 10_000),
    corsOrigin: process.env.CORS_ORIGIN ?? '*',
  };
}
