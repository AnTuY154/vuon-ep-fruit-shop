import { NextResponse } from 'next/server';
import { getOrders } from '@/lib/db';
import { getSheetOrders } from '@/lib/sheets';
import { buildSePayQrUrl } from '@/lib/sepay';

export const dynamic = 'force-dynamic';

/**
 * GET /api/payment-qr?orderId=VE-...&code=DH...
 * Trả ảnh QR cùng origin để điện thoại tải/lưu được. Ảnh VietQR gốc không có
 * CORS nên trình duyệt không fetch trực tiếp thành file được. Endpoint chỉ
 * phục vụ đúng đơn + mã thanh toán ngẫu nhiên của khách, không nhận URL tùy ý.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = (url.searchParams.get('orderId') || '').trim();
  const code = (url.searchParams.get('code') || '').trim().toUpperCase();
  if (!orderId || !code) {
    return NextResponse.json({ ok: false, error: 'Thiếu mã đơn hoặc mã thanh toán.' }, { status: 400 });
  }

  const local = getOrders().find((o) => o.id === orderId && o.paymentCode === code);
  const order = local || (await getSheetOrders().catch(() => [])).find((o) => o.id === orderId && o.paymentCode === code);
  if (!order) {
    return NextResponse.json({ ok: false, error: 'Không tìm thấy đơn thanh toán.' }, { status: 404 });
  }

  const qrUrl = buildSePayQrUrl(order);
  if (!qrUrl) {
    return NextResponse.json({ ok: false, error: 'SePay QR chưa được cấu hình.' }, { status: 503 });
  }

  const upstream = await fetch(qrUrl, { cache: 'no-store' });
  if (!upstream.ok) {
    return NextResponse.json({ ok: false, error: 'Không tải được ảnh QR.' }, { status: 502 });
  }
  const contentType = upstream.headers.get('content-type') || 'image/png';
  if (!contentType.startsWith('image/')) {
    return NextResponse.json({ ok: false, error: 'Ảnh QR không hợp lệ.' }, { status: 502 });
  }

  const bytes = await upstream.arrayBuffer();
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="goc-qua-qr-${code}.png"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
