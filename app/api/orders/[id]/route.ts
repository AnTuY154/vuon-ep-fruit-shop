import { NextResponse } from 'next/server';
import { getOrders, saveOrders } from '@/lib/db';
import { getSheetOrders, updateSheetOrderStatus, updateSheetPaymentStatus } from '@/lib/sheets';
import { requireAdmin } from '@/lib/admin-auth';

/** PATCH /api/orders/:id — admin đổi trạng thái đơn/thanh toán. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const orders = getOrders();
  let o = orders.find((x) => x.id === id);
  if (!o) {
    // Đơn chỉ còn trên Sheet (instance Vercel đã đổi): nạp vào local để sửa.
    const sheet = await getSheetOrders();
    o = sheet.find((x) => x.id === id);
    if (!o) return NextResponse.json({ ok: false, error: 'Không tìm thấy đơn.' }, { status: 404 });
    orders.push(o);
  }
  if (body.status) o.status = body.status;
  if (body.paymentStatus) o.paymentStatus = body.paymentStatus;
  // Ghi trạng thái vào Sheet (nguồn bền); file local trên Vercel chỉ là /tmp tạm.
  const statusUpdated = body.status ? await updateSheetOrderStatus(id, body.status) : false;
  const paymentUpdated = body.paymentStatus ? await updateSheetPaymentStatus(id, body.paymentStatus) : false;
  try { saveOrders(orders); } catch (e) { console.warn('[orders] lưu local thất bại:', (e as Error).message); }
  return NextResponse.json({ ok: true, order: o, sheetUpdated: statusUpdated || paymentUpdated });
}
