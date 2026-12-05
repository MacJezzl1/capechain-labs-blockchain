import { isValidAddress } from '@capechain/chain';
import { NextRequest, NextResponse } from 'next/server';
import { getChainContext } from '@/lib/supabase-chain';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await context.params;
    if (!isValidAddress(address)) {
      return NextResponse.json({ error: 'Invalid CapeChain address' }, { status: 400 });
    }
    const { chain } = await getChainContext();
    const account = chain.getAccount(address);
    const transactions = chain.getAddressTransactions(address);
    return NextResponse.json({
      address,
      balance: account.balance,
      nonce: account.nonce,
      tokens: account.tokens,
      transactions,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load address' },
      { status: 500 }
    );
  }
}
