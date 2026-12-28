import { NextResponse } from 'next/server';
import { recordSePayPayment } from '@/lib/store';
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
 * 3. Ghi vào Supabase DB bằng RPC khóa dòng đơn, chống trùng transaction ID.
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
  try {
    const result = await recordSePayPayment(paymentCode, transactionId, amount, paidAt);
    if (!result.matched) {
      console.warn('[sepay] không tìm thấy đơn theo mã thanh toán', { transactionId, paymentCode, amount });
      return ack({ matched: false, ignored: true, reason: 'order_not_found' });
    }
    return ack({ matched: true, duplicate: result.duplicate === true, amountMismatch: result.amountMismatch === true, orderId: result.orderId });
  } catch (e) {
    console.error('[sepay] ghi database thất bại', e);
    return ack({ matched: false, error: 'Không ghi được giao dịch vào database.' }, 500);
  }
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
