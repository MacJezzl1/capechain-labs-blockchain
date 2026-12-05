import {
  isValidAddress,
  type Block,
  type CapeChain,
  type Transaction,
} from '@capechain/chain';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import type { NodeConfig } from './config.js';
import type { P2PNetwork } from './p2p.js';
import type { ChainStorage } from './storage.js';

const TransactionSchema = z.object({
  id: z.string().length(64),
  type: z.enum([
    'TRANSFER',
    'TOKEN_CREATE',
    'TOKEN_MINT',
    'TOKEN_TRANSFER',
    'TOKEN_BURN',
  ]),
  from: z.string().regex(/^cape1[0-9a-f]{40}$/),
  to: z.string().regex(/^cape1[0-9a-f]{40}$/),
  amount: z.number().int().nonnegative().safe(),
  fee: z.number().int().nonnegative().safe(),
  nonce: z.number().int().nonnegative().safe(),
  timestamp: z.number().int().positive(),
  payload: z.record(z.unknown()).optional(),
  publicKey: z.string().length(64),
  signature: z.string().length(128),
});

const BlockSchema = z.object({
  index: z.number().int().nonnegative(),
  timestamp: z.number().int().positive(),
  prevHash: z.string().length(64),
  merkleRoot: z.string().length(64),
  nonce: z.number().int().nonnegative(),
  difficulty: z.number().int().positive(),
  hash: z.string().length(64),
  txs: z.array(z.any()).min(1),
});

export interface NodeServer {
  app: Express;
  server: http.Server;
  broadcastEvent: (event: string, data: unknown) => void;
}

export function createApiServer(opts: {
  chain: CapeChain;
  storage: ChainStorage;
  p2p: P2PNetwork;
  config: NodeConfig;
}): NodeServer {
  const { chain, storage, p2p, config } = opts;
  const app = express();

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const generalLimiter = rateLimit({
    windowMs: 60_000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const mineLimiter = rateLimit({
    windowMs: 10_000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Mining rate limit reached. Wait a few seconds.' },
  });

  app.use('/api', generalLimiter);

  const server = http.createServer(app);
  const clientWss = new WebSocketServer({ noServer: true });
  const p2pWss = p2p.getWssForUpgrade();

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url ?? '/').split('?')[0];
    if (urlPath === '/p2p') {
      p2pWss.handleUpgrade(request, socket, head, (ws) => {
        p2pWss.emit('connection', ws, request);
      });
    } else if (urlPath === '/ws') {
      clientWss.handleUpgrade(request, socket, head, (ws) => {
        clientWss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  const broadcastEvent = (event: string, data: unknown) => {
    const msg = JSON.stringify({ event, data, timestamp: Date.now() });
    for (const client of clientWss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
  };

  clientWss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        event: 'hello',
        data: {
          nodeName: config.nodeName,
          stats: chain.getStats(),
        },
        timestamp: Date.now(),
      })
    );
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      nodeName: config.nodeName,
      height: chain.getHeight(),
      peers: p2p.getPeers().length,
    });
  });

  app.get('/api/stats', (_req: Request, res: Response) => {
    res.json({
      ...chain.getStats(),
      nodeName: config.nodeName,
      peers: p2p.getPeers().length,
      networkType: 'showcase',
    });
  });

  app.get('/api/blocks', (req: Request, res: Response) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const offset = Math.max(0, Number(req.query.offset ?? 0));
    const all = [...chain.getBlocks()].reverse();
    res.json({
      total: all.length,
      blocks: all.slice(offset, offset + limit),
    });
  });

  app.get('/api/blocks/template', (req: Request, res: Response) => {
    const miner = String(req.query.miner ?? config.minerAddress);
    if (!isValidAddress(miner)) {
      res.status(400).json({ error: 'Invalid miner address' });
      return;
    }
    res.json(chain.createBlockTemplate(miner));
  });

  app.get('/api/blocks/:idOrHash', (req: Request, res: Response) => {
    const param = String(req.params.idOrHash);
    const block = /^\d+$/.test(param)
      ? chain.getBlockByIndex(Number(param))
      : chain.getBlockByHash(param);
    if (!block) {
      res.status(404).json({ error: 'Block not found' });
      return;
    }
    res.json(block);
  });

  app.post('/api/blocks/submit', mineLimiter, (req: Request, res: Response) => {
    const parsed = BlockSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid block payload', issues: parsed.error.issues });
      return;
    }
    const block = parsed.data as Block;
    const result = chain.addBlock(block);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    storage.saveBlocks(chain.getBlocks());
    p2p.broadcastBlock(block);
    broadcastEvent('block:new', { block, stats: chain.getStats() });
    res.status(201).json({ block, stats: chain.getStats() });
  });

  app.post('/api/mine', mineLimiter, (req: Request, res: Response) => {
    const miner =
      typeof req.body?.minerAddress === 'string' && req.body.minerAddress
        ? req.body.minerAddress
        : config.minerAddress;

    if (!isValidAddress(miner)) {
      res.status(400).json({ error: 'Invalid minerAddress' });
      return;
    }

    const block = chain.mineBlock(miner);
    storage.saveBlocks(chain.getBlocks());
    p2p.broadcastBlock(block);
    broadcastEvent('block:new', { block, stats: chain.getStats() });
    res.status(201).json({ block, stats: chain.getStats() });
  });

  app.get('/api/mempool', (_req: Request, res: Response) => {
    res.json({ txs: chain.getMempool() });
  });

  app.post('/api/tx', (req: Request, res: Response) => {
    const parsed = TransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transaction format', issues: parsed.error.issues });
      return;
    }
    const tx = parsed.data as Transaction;
    const result = chain.submitTransaction(tx);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    p2p.broadcastTx(tx);
    broadcastEvent('tx:new', { tx, mempoolSize: chain.getMempool().length });
    res.status(201).json({ tx, mempoolSize: chain.getMempool().length });
  });

  app.get('/api/tx/:id', (req: Request, res: Response) => {
    const found = chain.findTransaction(String(req.params.id));
    if (!found) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    res.json(found);
  });

  app.get('/api/address/:address', (req: Request, res: Response) => {
    const address = String(req.params.address);
    if (!isValidAddress(address)) {
      res.status(400).json({ error: 'Invalid CapeChain address' });
      return;
    }
    const account = chain.getAccount(address);
    const history = chain.getAddressTransactions(address);
    res.json({
      address,
      balance: account.balance,
      nonce: account.nonce,
      tokens: account.tokens,
      transactions: history,
    });
  });

  app.get('/api/tokens', (_req: Request, res: Response) => {
    res.json({ tokens: chain.getAllTokens() });
  });

  app.get('/api/tokens/:tokenId', (req: Request, res: Response) => {
    const token = chain.getToken(String(req.params.tokenId));
    if (!token) {
      res.status(404).json({ error: 'Token not found' });
      return;
    }
    res.json(token);
  });

  app.get('/api/peers', (_req: Request, res: Response) => {
    res.json({ peers: p2p.getPeers() });
  });

  app.get('/api/search', (req: Request, res: Response) => {
    const q = String(req.query.q ?? '').trim();
    if (!q) {
      res.status(400).json({ error: 'Missing query parameter q' });
      return;
    }

    if (/^\d+$/.test(q)) {
      const block = chain.getBlockByIndex(Number(q));
      if (block) {
        res.json({ kind: 'block', result: block });
        return;
      }
    }

    const blockByHash = chain.getBlockByHash(q);
    if (blockByHash) {
      res.json({ kind: 'block', result: blockByHash });
      return;
    }

    const tx = chain.findTransaction(q);
    if (tx) {
      res.json({ kind: 'transaction', result: tx });
      return;
    }

    if (isValidAddress(q)) {
      res.json({
        kind: 'address',
        result: {
          address: q,
          ...chain.getAccount(q),
          transactions: chain.getAddressTransactions(q),
        },
      });
      return;
    }

    const tokenById = chain.getToken(q);
    if (tokenById) {
      res.json({ kind: 'token', result: tokenById });
      return;
    }

    const upper = q.toUpperCase();
    const tokenBySymbol = chain
      .getAllTokens()
      .find((t) => t.symbol.toUpperCase() === upper || t.name.toUpperCase().includes(upper));
    if (tokenBySymbol) {
      res.json({ kind: 'token', result: tokenBySymbol });
      return;
    }

    res.status(404).json({ error: `No block, transaction, address, or token matched "${q}"` });
  });

  return { app, server, broadcastEvent };
}
