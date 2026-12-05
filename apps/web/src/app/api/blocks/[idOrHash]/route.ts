import { NextRequest, NextResponse } from 'next/server';
import { getChainContext } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ idOrHash: string }> }
) {
  try {
    const { idOrHash } = await context.params;
    const { chain } = await getChainContext();
    const block = /^\d+$/.test(idOrHash)
      ? chain.getBlockByIndex(Number(idOrHash))
      : chain.getBlockByHash(idOrHash);

    if (!block) {
      return NextResponse.json({ error: 'Block not found' }, { status: 404 });
    }
    return NextResponse.json(block);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load block' },
      { status: 500 }
    );
  }
}
