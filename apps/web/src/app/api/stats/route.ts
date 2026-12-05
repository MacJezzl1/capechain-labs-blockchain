import { NextResponse } from 'next/server';
import { getChainContext } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { chain, backend } = await getChainContext();
    return NextResponse.json({
      ...chain.getStats(),
      nodeName: backend === 'supabase' ? 'supabase-cloud' : 'vercel-memory',
      peers: backend === 'supabase' ? 1 : 0,
      networkType: 'showcase',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load stats' },
      { status: 500 }
    );
  }
}
