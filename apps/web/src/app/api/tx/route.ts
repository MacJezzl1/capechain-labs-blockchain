import type { Transaction } from '@capechain/chain';
import { NextRequest, NextResponse } from 'next/server';
import { getChainContext, persistTxToBackend } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const tx = (await req.json()) as Transaction;
    if (!tx || typeof tx.id !== 'string' || typeof tx.signature !== 'string') {
      return NextResponse.json({ error: 'Invalid transaction format' }, { status: 400 });
    }

    const { chain, supabase } = await getChainContext();
    const res = chain.submitTransaction(tx);
    if (!res.valid) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    await persistTxToBackend(supabase, tx);
    return NextResponse.json(
      { tx, mempoolSize: chain.getMempool().length },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Transaction submission failed' },
      { status: 500 }
    );
  }
}
