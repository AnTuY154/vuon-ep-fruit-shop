import { NextResponse } from 'next/server';
import { quoteShipping } from '@/lib/shipping';

export const dynamic = 'force-dynamic';

/** POST /api/shipping-quote { address } — tính ship ngay khi khách nhập địa chỉ. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({})) as { address?: string };
  try {
    const quote = await quoteShipping(body.address || '');
    return NextResponse.json({ ok: true, quote });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message || 'Chưa tính được phí ship.' },
      { status: 400 },
    );
  }
}
