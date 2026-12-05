import type { Block } from '@capechain/chain';
import { NextRequest, NextResponse } from 'next/server';
import { getChainContext, persistBlockToBackend } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const block = (await req.json()) as Block;
    if (!block || typeof block.index !== 'number' || !Array.isArray(block.txs)) {
      return NextResponse.json({ error: 'Invalid block payload' }, { status: 400 });
    }

    const { chain, supabase } = await getChainContext();
    const res = chain.addBlock(block);
    if (!res.valid) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    await persistBlockToBackend(supabase, block);
    return NextResponse.json({ block, stats: chain.getStats() }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Block submission failed' },
      { status: 500 }
    );
  }
}
