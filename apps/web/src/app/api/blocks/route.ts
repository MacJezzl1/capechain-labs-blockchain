import { NextRequest, NextResponse } from 'next/server';
import { getChainContext } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get('limit') ?? 20)));
    const offset = Math.max(0, Number(req.nextUrl.searchParams.get('offset') ?? 0));
    const { chain } = await getChainContext();
    const all = [...chain.getBlocks()].reverse();
    return NextResponse.json({
      total: all.length,
      blocks: all.slice(offset, offset + limit),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load blocks' },
      { status: 500 }
    );
  }
}
