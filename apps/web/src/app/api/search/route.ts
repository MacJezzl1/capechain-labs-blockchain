import { isValidAddress } from '@capechain/chain';
import { NextRequest, NextResponse } from 'next/server';
import { getChainContext } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
    if (!q) {
      return NextResponse.json({ error: 'Missing query parameter q' }, { status: 400 });
    }

    const { chain } = await getChainContext();

    if (/^\d+$/.test(q)) {
      const block = chain.getBlockByIndex(Number(q));
      if (block) return NextResponse.json({ kind: 'block', result: block });
    }

    const blockByHash = chain.getBlockByHash(q);
    if (blockByHash) return NextResponse.json({ kind: 'block', result: blockByHash });

    const tx = chain.findTransaction(q);
    if (tx) return NextResponse.json({ kind: 'transaction', result: tx });

    if (isValidAddress(q)) {
      return NextResponse.json({
        kind: 'address',
        result: {
          address: q,
          ...chain.getAccount(q),
          transactions: chain.getAddressTransactions(q),
        },
      });
    }

    const tokenById = chain.getToken(q);
    if (tokenById) return NextResponse.json({ kind: 'token', result: tokenById });

    const upper = q.toUpperCase();
    const tokenBySymbol = chain
      .getAllTokens()
      .find(
        (t) =>
          t.symbol.toUpperCase() === upper || t.name.toUpperCase().includes(upper)
      );
    if (tokenBySymbol) {
      return NextResponse.json({ kind: 'token', result: tokenBySymbol });
    }

    return NextResponse.json(
      { error: `No block, transaction, address, or token matched "${q}"` },
      { status: 404 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Search failed' },
      { status: 500 }
    );
  }
}
