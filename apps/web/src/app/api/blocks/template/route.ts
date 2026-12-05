import { isValidAddress } from '@capechain/chain';
import { NextRequest, NextResponse } from 'next/server';
import { getChainContext } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

const DEFAULT_MINER = 'cape10000000000000000000000000000000000000001';

export async function GET(req: NextRequest) {
  try {
    const miner = req.nextUrl.searchParams.get('miner') || DEFAULT_MINER;
    if (!isValidAddress(miner)) {
      return NextResponse.json({ error: 'Invalid miner address' }, { status: 400 });
    }
    const { chain } = await getChainContext();
    return NextResponse.json(chain.createBlockTemplate(miner));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to build template' },
      { status: 500 }
    );
  }
}
