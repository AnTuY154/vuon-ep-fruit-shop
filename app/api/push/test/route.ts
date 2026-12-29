import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sendNewOrderPush } from '@/lib/push';

export async function POST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const result = await sendNewOrderPush({
    id: 'THU-NGHIEM', customerName: 'Thông báo thử', total: 0, paymentMethod: 'COD',
  } as any);
  return NextResponse.json({ ok: result.sent > 0, ...result }, { status: result.sent > 0 ? 200 : 502 });
}
