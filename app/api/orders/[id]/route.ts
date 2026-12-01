import { NextResponse } from 'next/server';
import { getOrders, saveOrders } from '@/lib/db';

/** PATCH /api/orders/:id — đổi trạng thái đơn (REST). Cũng hỗ trợ PATCH /api/orders với {id, status} trong body. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const orders = getOrders();
  const o = orders.find((x) => x.id === id);
  if (!o) return NextResponse.json({ ok: false, error: 'Không tìm thấy đơn.' }, { status: 404 });
  if (body.status) o.status = body.status;
  if (body.paymentStatus) o.paymentStatus = body.paymentStatus;
  saveOrders(orders);
  return NextResponse.json({ ok: true, order: o });
}
