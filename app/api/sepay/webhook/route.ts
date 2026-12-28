import { NextResponse } from 'next/server';
import { getOrders, saveOrders } from '@/lib/db';
import { getSheetOrders, recordSheetSePayPayment, updateSheetPaymentStatus } from '@/lib/sheets';
import {
  extractPaymentCode,
  payloadMatchesConfiguredAccount,
  sepayConfig,
  verifySePaySignature,
} from '@/lib/sepay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function ack(body: Record<string, unknown>, status = 201) {
  return NextResponse.json({ success: status < 300, ...body }, { status });
}

/**
 * POST /api/sepay/webhook — nhận webhook "Có tiền vào" của SePay (gói Free).
 *
 * Luồng an toàn:
 * 1. Xác thực HMAC-SHA256 trên raw body + timestamp chống replay (±5 phút).
 * 2. Chỉ nhận giao dịch tiền vào, đúng tài khoản/VA đã cấu hình, có mã DH...
 * 3. Ưu tiên ghi qua Apps Script `recordSePayPayment` (Sheet là nguồn bền,
 *    chống trùng theo transaction ID). Nếu Apps Script chưa hỗ trợ action
 *    mới, fallback khớp đơn local/Sheet và cập nhật trạng thái thanh toán.
 * 4. Chỉ đánh dấu Đã thanh toán khi số tiền nhận >= tổng đơn. Thiếu tiền thì
 *    ghi nhận để admin đối soát tay, không tự xác nhận.
 */
export async function POST(req: Request) {
  const cfg = sepayConfig();
  if (!cfg.webhookConfigured) {
    return ack({ matched: false, error: 'SePay webhook chưa cấu hình secret.' }, 503);
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-sepay-signature');
  const timestamp = req.headers.get('x-sepay-timestamp');
  if (!verifySePaySignature(rawBody, signature, timestamp)) {
    return ack({ matched: false, error: 'Chữ ký webhook không hợp lệ.' }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return ack({ matched: false, error: 'Payload không phải JSON hợp lệ.' }, 400);
  }

  const transactionId = payload.id == null ? '' : String(payload.id);
  const transferType = String(payload.transferType || '').toLowerCase();
  const amount = Number(payload.transferAmount || 0);
  const paymentCode = extractPaymentCode(payload);

  // Giao dịch tiền ra / payload gửi thử không có mã đơn: xác nhận đã nhận để
  // SePay không retry, nhưng không chạm vào đơn nào.
  if (transferType !== 'in' || !transactionId || !Number.isFinite(amount) || amount <= 0 || !paymentCode) {
    return ack({ matched: false, ignored: true });
  }
  if (!payloadMatchesConfiguredAccount(payload)) {
    console.warn('[sepay] webhook đúng chữ ký nhưng khác tài khoản/VA cấu hình', { transactionId, paymentCode });
    return ack({ matched: false, ignored: true, reason: 'account_mismatch' });
  }

  const paidAt = new Date().toISOString();

  // Lớp bền vững: Apps Script tìm đơn trong Sheet + chống trùng transaction ID.
  const sheetResult = await recordSheetSePayPayment({ paymentCode, transactionId, amount, paidAt });
  if (sheetResult?.matched) {
    // Đồng bộ bản local nếu instance này đang giữ đơn (admin xem ngay).
    try {
      const orders = getOrders();
      const local = orders.find((o) => o.paymentCode === paymentCode || o.id === sheetResult.orderId);
      if (local && !sheetResult.amountMismatch) {
        local.paymentStatus = 'Đã thanh toán';
        local.paymentTransactionId = transactionId;
        local.paidAmount = amount;
        local.paidAt = paidAt;
        saveOrders(orders);
      }
    } catch (e) {
      console.warn('[sepay] đồng bộ local sau webhook thất bại:', (e as Error).message);
    }
    return ack({
      matched: true,
      duplicate: sheetResult.duplicate === true,
      amountMismatch: sheetResult.amountMismatch === true,
      orderId: sheetResult.orderId,
    });
  }

  // Fallback khi Apps Script chưa có action recordSePayPayment: khớp đơn từ
  // local + Sheet đọc qua gviz. Vẫn chống trùng theo transaction ID đã lưu.
  const localOrders = getOrders();
  let order = localOrders.find((o) => o.paymentCode === paymentCode);
  if (!order) {
    const sheetOrders = await getSheetOrders().catch(() => []);
    order = sheetOrders.find((o) => o.paymentCode === paymentCode);
    if (order) localOrders.push(order);
  }

  if (!order) {
    // Payload gửi thử của SePay cũng rơi vào đây. Ack để không retry vô ích;
    // giao dịch thật không khớp vẫn còn trong nhật ký SePay để đối soát tay.
    console.warn('[sepay] không tìm thấy đơn theo mã thanh toán', { transactionId, paymentCode, amount });
    return ack({ matched: false, ignored: true, reason: 'order_not_found' });
  }

  if (order.paymentTransactionId === transactionId && order.paymentStatus === 'Đã thanh toán') {
    return ack({ matched: true, duplicate: true, orderId: order.id });
  }
  if (order.paymentStatus === 'Đã thanh toán') {
    console.warn('[sepay] đơn đã thanh toán nhưng nhận thêm giao dịch khác', { transactionId, paymentCode, orderId: order.id });
    return ack({ matched: true, duplicate: true, orderId: order.id });
  }
  if (amount < order.total) {
    order.paymentTransactionId = transactionId;
    order.paidAmount = amount;
    order.paidAt = paidAt;
    try { saveOrders(localOrders); } catch { /* Sheet/SePay log vẫn là nguồn đối soát */ }
    console.warn('[sepay] khách chuyển thiếu tiền', { transactionId, paymentCode, orderId: order.id, amount, total: order.total });
    return ack({ matched: true, amountMismatch: true, orderId: order.id });
  }

  order.paymentStatus = 'Đã thanh toán';
  order.paymentTransactionId = transactionId;
  order.paidAmount = amount;
  order.paidAt = paidAt;
  try { saveOrders(localOrders); } catch (e) {
    console.warn('[sepay] lưu local sau webhook thất bại:', (e as Error).message);
  }
  const sheetUpdated = await updateSheetPaymentStatus(order.id, 'Đã thanh toán');
  return ack({ matched: true, duplicate: false, orderId: order.id, sheetUpdated });
}

export async function GET() {
  const cfg = sepayConfig();
  return NextResponse.json({
    ok: true,
    service: 'sepay-webhook',
    configured: cfg.webhookConfigured,
    paymentPrefix: cfg.paymentPrefix,
  });
}
