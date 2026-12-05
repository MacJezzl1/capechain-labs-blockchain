import {
  CAPE_UNIT,
  CapeChain,
  computeTokenId,
  generateKeypair,
  signTransaction,
  type Block,
  type Transaction,
} from '@capechain/chain';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Pool } from 'pg';

interface DbBlockRow {
  index: number;
  timestamp: number;
  prev_hash: string;
  merkle_root: string;
  nonce: number;
  difficulty: number;
  hash: string;
  txs: Transaction[];
}

interface DbMempoolRow {
  id: string;
  tx: Transaction;
  fee: number;
}

let pgPool: Pool | null = null;

function getPgPool(): Pool | null {
  const connStr = process.env.DATABASE_URL || process.env.DIRECT_URL;
  if (!connStr) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: connStr,
      ssl: { rejectUnauthorized: false },
      max: 5,
    });
  }
  return pgPool;
}

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function buildShowcaseSeedChain(): CapeChain {
  const chain = new CapeChain();
  const treasury = generateKeypair();
  const labs = generateKeypair();
  const stellenbosch = generateKeypair();
  const solarGrid = generateKeypair();

  chain.mineBlock(treasury.address);
  chain.mineBlock(labs.address);
  chain.mineBlock(stellenbosch.address);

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

  chain.mineBlock(treasury.address);
  chain.mineBlock(solarGrid.address);
  chain.mineBlock(labs.address);

  return chain;
}

let memoryFallbackChain: CapeChain | null = null;

function rowToBlock(row: DbBlockRow): Block {
  return {
    index: Number(row.index),
    timestamp: Number(row.timestamp),
    prevHash: row.prev_hash,
    merkleRoot: row.merkle_root,
    nonce: Number(row.nonce),
    difficulty: Number(row.difficulty),
    hash: row.hash,
    txs: typeof row.txs === 'string' ? JSON.parse(row.txs) : (row.txs ?? []),
  };
}

function blockToRow(block: Block): DbBlockRow {
  return {
    index: block.index,
    timestamp: block.timestamp,
    prev_hash: block.prevHash,
    merkle_root: block.merkleRoot,
    nonce: block.nonce,
    difficulty: block.difficulty,
    hash: block.hash,
    txs: block.txs,
  };
}

export async function getChainContext(): Promise<{
  chain: CapeChain;
  backend: 'supabase' | 'memory';
  supabase: SupabaseClient | null;
}> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data: rows, error } = await supabase
      .from('capechain_blocks')
      .select('*')
      .order('index', { ascending: true });

    if (error) {
      throw new Error(`Supabase read failed: ${error.message}`);
    }

    let chain: CapeChain;
    if (!rows || rows.length === 0) {
      chain = buildShowcaseSeedChain();
      const seedRows = chain.getBlocks().map(blockToRow);
      const { error: insertErr } = await supabase
        .from('capechain_blocks')
        .upsert(seedRows, { onConflict: 'index' });
      if (insertErr) {
        throw new Error(`Supabase seed failed: ${insertErr.message}`);
      }
    } else {
      chain = new CapeChain({}, (rows as DbBlockRow[]).map(rowToBlock));
    }

    const { data: memRows } = await supabase
      .from('capechain_mempool')
      .select('*')
      .order('fee', { ascending: false });

    if (memRows) {
      for (const row of memRows as DbMempoolRow[]) {
        chain.submitTransaction(row.tx);
      }
    }

    return { chain, backend: 'supabase', supabase };
  }

  const pool = getPgPool();
  if (pool) {
    const { rows } = await pool.query<DbBlockRow>(
      'SELECT * FROM public.capechain_blocks ORDER BY index ASC'
    );

    let chain: CapeChain;
    if (rows.length === 0) {
      chain = buildShowcaseSeedChain();
      for (const b of chain.getBlocks()) {
        await pool.query(
          `INSERT INTO public.capechain_blocks
            (index, timestamp, prev_hash, merkle_root, nonce, difficulty, hash, txs)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (index) DO NOTHING`,
          [
            b.index,
            b.timestamp,
            b.prevHash,
            b.merkleRoot,
            b.nonce,
            b.difficulty,
            b.hash,
            JSON.stringify(b.txs),
          ]
        );
      }
    } else {
      chain = new CapeChain({}, rows.map(rowToBlock));
    }

    const { rows: memRows } = await pool.query<DbMempoolRow>(
      'SELECT id, tx, fee FROM public.capechain_mempool ORDER BY fee DESC'
    );
    for (const row of memRows) {
      const tx = typeof row.tx === 'string' ? (JSON.parse(row.tx) as Transaction) : row.tx;
      chain.submitTransaction(tx);
    }

    return { chain, backend: 'supabase', supabase: null };
  }

  if (!memoryFallbackChain) {
    memoryFallbackChain = buildShowcaseSeedChain();
  }
  return { chain: memoryFallbackChain, backend: 'memory', supabase: null };
}

export async function persistBlockToBackend(
  supabase: SupabaseClient | null,
  block: Block
): Promise<void> {
  if (supabase) {
    const { error } = await supabase
      .from('capechain_blocks')
      .insert(blockToRow(block));
    if (error) {
      throw new Error(`Failed to persist block #${block.index}: ${error.message}`);
    }
    const confirmedIds = block.txs.map((t) => t.id);
    if (confirmedIds.length > 0) {
      await supabase.from('capechain_mempool').delete().in('id', confirmedIds);
    }
    return;
  }

  const pool = getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO public.capechain_blocks
        (index, timestamp, prev_hash, merkle_root, nonce, difficulty, hash, txs)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        block.index,
        block.timestamp,
        block.prevHash,
        block.merkleRoot,
        block.nonce,
        block.difficulty,
        block.hash,
        JSON.stringify(block.txs),
      ]
    );
    const confirmedIds = block.txs.map((t) => t.id);
    if (confirmedIds.length > 0) {
      await pool.query(
        'DELETE FROM public.capechain_mempool WHERE id = ANY($1::text[])',
        [confirmedIds]
      );
    }
  }
}

export async function persistTxToBackend(
  supabase: SupabaseClient | null,
  tx: Transaction
): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('capechain_mempool').insert({
      id: tx.id,
      tx,
      fee: tx.fee,
    });
    if (error) {
      throw new Error(`Failed to persist tx ${tx.id}: ${error.message}`);
    }
    return;
  }

  const pool = getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO public.capechain_mempool (id, tx, fee) VALUES ($1, $2, $3)`,
      [tx.id, JSON.stringify(tx), tx.fee]
    );
  }
}
