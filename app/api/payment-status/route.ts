import { NextResponse } from 'next/server';
import { getOrderByPayment } from '@/lib/store';

export const dynamic = 'force-dynamic';

/**
 * GET /api/payment-status?orderId=VE-...&code=DH...
 * Khách dùng mã thanh toán ngẫu nhiên của chính đơn để xem trạng thái chờ/đã
 * thanh toán. Endpoint chỉ trả thông tin thanh toán tối thiểu, không trả
 * tên/SĐT/địa chỉ khách.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = (url.searchParams.get('orderId') || '').trim();
  const code = (url.searchParams.get('code') || '').trim().toUpperCase();
  if (!orderId || !code) {
    return NextResponse.json({ ok: false, error: 'Thiếu mã đơn hoặc mã thanh toán.' }, { status: 400 });
  }

  const order = await getOrderByPayment(orderId, code).catch(() => null);
  if (!order) {
    return NextResponse.json({ ok: false, error: 'Không tìm thấy đơn thanh toán.' }, { status: 404 });
  }

  const expired = Boolean(order.paymentExpiresAt && Date.now() > Date.parse(order.paymentExpiresAt));
  return NextResponse.json({
    ok: true,
    orderId: order.id,
    paymentCode: order.paymentCode,
    paymentStatus: order.paymentStatus,
    paid: order.paymentStatus === 'Đã thanh toán',
    amount: order.total,
    paidAmount: order.paidAmount || null,
    expiresAt: order.paymentExpiresAt || null,
    expired: expired && order.paymentStatus !== 'Đã thanh toán',
  });
}
