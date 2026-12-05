import type { Block, CapeChain, Transaction } from '@capechain/chain';
import { WebSocket, WebSocketServer } from 'ws';
import type { ChainStorage } from './storage.js';

export type P2PMessage =
  | { type: 'HELLO'; nodeName: string; height: number; latestHash: string }
  | { type: 'GET_CHAIN' }
  | { type: 'CHAIN_DATA'; blocks: Block[] }
  | { type: 'NEW_BLOCK'; block: Block }
  | { type: 'NEW_TX'; tx: Transaction };

export interface PeerInfo {
  id: string;
  url?: string;
  direction: 'inbound' | 'outbound';
  nodeName?: string;
  height?: number;
  connectedAt: number;
}

export class P2PNetwork {
  private readonly wss: WebSocketServer;
  private readonly peers = new Map<WebSocket, PeerInfo>();
  private readonly outboundUrls = new Set<string>();
  private readonly chain: CapeChain;
  private readonly storage: ChainStorage;
  private readonly nodeName: string;
  private readonly onEvent: (event: string, data: unknown) => void;
  private counter = 0;

  constructor(opts: {
    chain: CapeChain;
    storage: ChainStorage;
    nodeName: string;
    p2pPort: number;
    onEvent: (event: string, data: unknown) => void;
  }) {
    this.chain = opts.chain;
    this.storage = opts.storage;
    this.nodeName = opts.nodeName;
    this.onEvent = opts.onEvent;

    this.wss = new WebSocketServer({ port: opts.p2pPort });
    this.wss.on('connection', (ws) => {
      this.registerSocket(ws, {
        id: `in-${++this.counter}`,
        direction: 'inbound',
        connectedAt: Date.now(),
      });
    });
    this.wss.on('error', (err) => {
      console.error(`[p2p] Dedicated P2P port error:`, err.message);
    });
  }

  getWssForUpgrade(): WebSocketServer {
    return this.wss;
  }

  connectToPeers(urls: string[]): void {
    for (const url of urls) {
      if (!url || this.outboundUrls.has(url)) continue;
      this.outboundUrls.add(url);
      this.dialPeer(url);
    }
  }

  private dialPeer(url: string, attempt = 0): void {
    const ws = new WebSocket(url);
    ws.on('open', () => {
      this.registerSocket(ws, {
        id: `out-${++this.counter}`,
        url,
        direction: 'outbound',
        connectedAt: Date.now(),
      });
    });
    ws.on('close', () => {
      this.peers.delete(ws);
      const delay = Math.min(30_000, 2000 * Math.pow(1.5, Math.min(attempt, 6)));
      setTimeout(() => this.dialPeer(url, attempt + 1), delay);
    });
    ws.on('error', () => {
      // Handled by close event
    });
  }

  private registerSocket(ws: WebSocket, info: PeerInfo): void {
    this.peers.set(ws, info);
    this.send(ws, {
      type: 'HELLO',
      nodeName: this.nodeName,
      height: this.chain.getHeight(),
      latestHash: this.chain.getLatestBlock().hash,
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as P2PMessage;
        this.handleMessage(ws, msg);
      } catch {
        // Ignore malformed P2P frames
      }
    });

    ws.on('close', () => {
      this.peers.delete(ws);
    });
  }

  private handleMessage(ws: WebSocket, msg: P2PMessage): void {
    const peer = this.peers.get(ws);

    switch (msg.type) {
      case 'HELLO': {
        if (peer) {
          peer.nodeName = msg.nodeName;
          peer.height = msg.height;
        }
        if (msg.height > this.chain.getHeight()) {
          this.send(ws, { type: 'GET_CHAIN' });
        }
        break;
      }
      case 'GET_CHAIN': {
        this.send(ws, { type: 'CHAIN_DATA', blocks: this.chain.getBlocks() });
        break;
      }
      case 'CHAIN_DATA': {
        const res = this.chain.replaceChain(msg.blocks);
        if (res.replaced) {
          this.storage.saveBlocks(this.chain.getBlocks());
          this.onEvent('chain:reorg', {
            height: this.chain.getHeight(),
            reorgDepth: res.reorgDepth,
            requeuedTxs: res.requeuedTxs,
          });
        }
        break;
      }
      case 'NEW_BLOCK': {
        const latest = this.chain.getLatestBlock();
        if (msg.block.hash === latest.hash) return;

        if (msg.block.index > latest.index + 1) {
          this.send(ws, { type: 'GET_CHAIN' });
          return;
        }

        const res = this.chain.addBlock(msg.block);
        if (res.valid) {
          this.storage.saveBlocks(this.chain.getBlocks());
          this.onEvent('block:new', {
            block: msg.block,
            stats: this.chain.getStats(),
          });
          this.broadcast({ type: 'NEW_BLOCK', block: msg.block }, ws);
        } else if (msg.block.index >= latest.index) {
          // Potential fork — request full chain for fork choice
          this.send(ws, { type: 'GET_CHAIN' });
        }
        break;
      }
      case 'NEW_TX': {
        const res = this.chain.submitTransaction(msg.tx);
        if (res.valid) {
          this.onEvent('tx:new', {
            tx: msg.tx,
            mempoolSize: this.chain.getMempool().length,
          });
          this.broadcast({ type: 'NEW_TX', tx: msg.tx }, ws);
        }
        break;
      }
    }
  }

  broadcastBlock(block: Block): void {
    this.broadcast({ type: 'NEW_BLOCK', block });
  }

  broadcastTx(tx: Transaction): void {
    this.broadcast({ type: 'NEW_TX', tx });
  }

  private broadcast(msg: P2PMessage, exclude?: WebSocket): void {
    const payload = JSON.stringify(msg);
    for (const ws of this.peers.keys()) {
      if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }

  private send(ws: WebSocket, msg: P2PMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  getPeers(): PeerInfo[] {
    return [...this.peers.values()];
  }

  close(): void {
    for (const ws of this.peers.keys()) {
      ws.close();
    }
    this.wss.close();
  }
}
