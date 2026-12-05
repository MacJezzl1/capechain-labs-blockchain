import { isValidAddress } from '@capechain/chain';
import { NextRequest, NextResponse } from 'next/server';
import { getChainContext, persistBlockToBackend } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

const DEFAULT_MINER = 'cape10000000000000000000000000000000000000001';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { minerAddress?: string };
    const miner =
      typeof body?.minerAddress === 'string' && body.minerAddress
        ? body.minerAddress
        : DEFAULT_MINER;

    if (!isValidAddress(miner)) {
      return NextResponse.json({ error: 'Invalid minerAddress' }, { status: 400 });
    }

    const { chain, supabase } = await getChainContext();
    const block = chain.mineBlock(miner);
    await persistBlockToBackend(supabase, block);

    return NextResponse.json({ block, stats: chain.getStats() }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Mining failed' },
      { status: 500 }
    );
  }
}
