# CapeChain Blockchain — CapeChain Labs

> **Showcase Network Notice:** CapeChain is a real, working Proof-of-Work blockchain, P2P network, Ed25519 wallet, and 3D explorer built by **CapeChain Labs** (Cape Town, South Africa) for live technical demonstration. It is a showcase network, not a live financial product.

## Architecture

```
CapeChain Labs Blockchain/
├── packages/
│   ├── chain/        # @capechain/chain — Core PoW, Ed25519, Merkle, Mempool, Fork-Choice/Reorg, CAPE-20 Tokens
│   └── node/         # @capechain/node  — Express REST + WS API, WebSocket P2P Mesh, Atomic JSON Persistence, Seed
├── apps/
│   └── web/          # @capechain/web   — Next.js 15 + Tailwind + React Three Fiber 3D Explorer + Wallet + Token Studio
├── scripts/
│   └── demo-60s.mjs  # 60-second live end-to-end investor demo script
├── Dockerfile        # Multi-stage container for Render / Fly.io / Railway
└── docker-compose.yml# 3-node local P2P cluster
```

### Core Protocol Highlights
- **Blocks & PoW**: SHA-256 Proof-of-Work with adjustable difficulty targeting ~10s blocks and block reward halving.
- **Cryptography**: Ed25519 keypairs (`@noble/ed25519`), `cape1...` addresses, Merkle roots, and nonce-based replay protection. Private keys stay 100% client-side and never touch the server.
- **Fork Choice & Reorg**: Cumulative PoW work comparison (`replaceChain`) with automatic orphaned transaction requeuing.
- **CAPE-20 Token Standard**: Native `TOKEN_CREATE`, `TOKEN_MINT`, `TOKEN_TRANSFER`, and `TOKEN_BURN` transactions validated directly in consensus.
- **P2P Sync**: WebSocket mesh on both dedicated `P2P_PORT` and `/p2p` HTTP upgrade path (ideal for single-port free PaaS hosts).

---

## Zero-Cost Cloud Deployment (Supabase + Vercel — No Local Server Needed)

You can run the entire CapeChain Blockchain + 3D Explorer **100% in the cloud** on **Supabase (Free Tier)** + **Vercel (Free Tier)**:

### Step 1: Create a Free Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open the **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql). This creates `capechain_blocks` and `capechain_mempool` with Row Level Security and **Supabase Realtime** enabled.
3. Copy your **Project URL**, **anon public key**, and **service_role secret** from **Project Settings → API**.

### Step 2: Deploy to Vercel (Free Tier)
1. Push this repo to GitHub and import it in [vercel.com](https://vercel.com).
2. Set **Root Directory** to `apps/web`.
3. Add these Environment Variables in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-only, used by Next.js API routes to validate PoW & Ed25519 signatures before writing to Postgres)*
4. Click **Deploy**. On the very first page load, CapeChain automatically seeds the Genesis block, 10 PoW blocks, and 3 CAPE-20 tokens (`ZARX`, `CPTX`, `SOLR`) into your Supabase database!

---

## Optional: Local Dev or Multi-Node P2P Cluster

```bash
pnpm install
pnpm --filter @capechain/chain build
pnpm dev
```

- **3D Web Explorer**: http://localhost:3000
- **Node REST + WS API**: http://localhost:4000

### Run Unit Tests
```bash
pnpm test
```

### Run the 60-Second Live Demo Script
With the node running (`pnpm dev:node` or `pnpm dev`):
```bash
pnpm demo
```

### Run a 3-Node P2P Cluster with Docker
```bash
docker compose up --build
```

---

## Zero-Cost Deployment Guide

### 1. Deploy Nodes (Render / Fly.io / Railway Free Tier)
1. Push this repository to GitHub.
2. Create a Web Service on **Render** (or **Fly.io** / **Railway**) using the root `Dockerfile`.
3. Set environment variables:
   - `PORT=4000`
   - `NODE_NAME=cape-node-1`
   - `DATA_DIR=/tmp/cape-data` (or attach a free persistent volume if available)
   - `CORS_ORIGIN=https://your-vercel-app.vercel.app`
4. Optional: Deploy a second & third free node and set `PEERS=wss://your-node-1.onrender.com/p2p` to form a live multi-region P2P mesh!

### 2. Deploy Web App (Vercel Free Tier)
1. Import the repo in **Vercel** and set **Root Directory** to `apps/web`.
2. Set environment variables:
   - `NEXT_PUBLIC_API_URL=https://your-node-1.onrender.com`
   - `NEXT_PUBLIC_WS_URL=wss://your-node-1.onrender.com/ws`
3. Deploy!
