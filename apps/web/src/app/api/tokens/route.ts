import { NextResponse } from 'next/server';
import { getChainContext } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { chain } = await getChainContext();
    return NextResponse.json({ tokens: chain.getAllTokens() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load tokens' },
      { status: 500 }
    );
  }
}
