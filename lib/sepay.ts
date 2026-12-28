import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import type { Order } from './types';

/**
 * SePay cho Góc Quả — gói Free dùng 1 webhook duy nhất.
 *
 * Biến môi trường phía server (đặt trên Vercel, không commit giá trị thật):
 * - SEPAY_BANK_CODE: mã ngân hàng cho QR, VD BIDV.
 * - SEPAY_ACCOUNT_NUMBER: số tài khoản chính hoặc VA nhận tiền.
 * - SEPAY_ACCOUNT_HOLDER: tên chủ tài khoản hiển thị trên QR.
 * - SEPAY_WEBHOOK_SECRET: secret HMAC-SHA256, trùng secret cấu hình ở SePay.
 * - SEPAY_PAYMENT_PREFIX: tiền tố mã thanh toán, mặc định DH (khớp cấu hình SePay hiện tại).
 * - SEPAY_PAYMENT_TTL_MINUTES: thời gian giữ QR/mã thanh toán, mặc định 30 phút.
 */

export type SePayConfig = {
  bankCode: string;
  accountNumber: string;
  accountHolder: string;
  webhookSecret: string;
  paymentPrefix: string;
  ttlMinutes: number;
  qrConfigured: boolean;
  webhookConfigured: boolean;
};

function cleanAccount(value: string): string {
  return value.replace(/[^0-9A-Za-z]/g, '').trim();
}

export function sepayConfig(): SePayConfig {
  const bankCode = (process.env.SEPAY_BANK_CODE || 'BIDV').trim();
  const accountNumber = cleanAccount(process.env.SEPAY_ACCOUNT_NUMBER || '');
  const accountHolder = (process.env.SEPAY_ACCOUNT_HOLDER || '').trim();
  const webhookSecret = (process.env.SEPAY_WEBHOOK_SECRET || '').trim();
  const paymentPrefix = (process.env.SEPAY_PAYMENT_PREFIX || 'DH').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'DH';
  const ttlRaw = Number(process.env.SEPAY_PAYMENT_TTL_MINUTES || 30);
  const ttlMinutes = Number.isFinite(ttlRaw) && ttlRaw >= 5 && ttlRaw <= 24 * 60 ? Math.round(ttlRaw) : 30;
  return {
    bankCode,
    accountNumber,
    accountHolder,
    webhookSecret,
    paymentPrefix,
    ttlMinutes,
    qrConfigured: Boolean(bankCode && accountNumber),
    webhookConfigured: webhookSecret.length >= 16,
  };
}

export function sepayPublicStatus() {
  const c = sepayConfig();
  return {
    qrConfigured: c.qrConfigured,
    webhookConfigured: c.webhookConfigured,
    bankCode: c.bankCode,
    accountLast4: c.accountNumber ? c.accountNumber.slice(-4) : '',
    accountHolder: c.accountHolder,
    paymentPrefix: c.paymentPrefix,
    ttlMinutes: c.ttlMinutes,
    webhookPath: '/api/sepay/webhook',
    label: c.qrConfigured && c.webhookConfigured
      ? `Đã cấu hình SePay QR + webhook HMAC (${c.bankCode} ****${c.accountNumber.slice(-4)}, mã ${c.paymentPrefix} + 10 số)`
      : 'Chưa đủ cấu hình SePay — cần SEPAY_ACCOUNT_NUMBER và SEPAY_WEBHOOK_SECRET trên Vercel',
  };
}

/** Mã thanh toán khớp cấu hình SePay: tiền tố DH + hậu tố 10 chữ số. */
export function generatePaymentCode(existingCodes: Iterable<string> = []): string {
  const { paymentPrefix } = sepayConfig();
  const existing = new Set([...existingCodes].map((x) => String(x).toUpperCase()));
  for (let attempt = 0; attempt < 50; attempt++) {
    const suffix = String(randomInt(0, 10_000_000_000)).padStart(10, '0');
    const code = `${paymentPrefix}${suffix}`;
    if (!existing.has(code)) return code;
  }
  throw new Error('Không sinh được mã thanh toán duy nhất.');
}

export function paymentExpiryIso(from = new Date()): string {
  return new Date(from.getTime() + sepayConfig().ttlMinutes * 60_000).toISOString();
}

export function buildSePayQrUrl(order: Pick<Order, 'total' | 'paymentCode'>): string | null {
  const c = sepayConfig();
  if (!c.qrConfigured || !order.paymentCode) return null;
  const params = new URLSearchParams({
    acc: c.accountNumber,
    bank: c.bankCode,
    amount: String(Math.round(order.total)),
    des: order.paymentCode,
    template: 'compact',
    showinfo: 'true',
    store: 'Goc Qua',
  });
  if (c.accountHolder) params.set('holder', c.accountHolder);
  return `https://vietqr.app/img?${params.toString()}`;
}

export function paymentInfoForOrder(order: Order) {
  if (order.paymentMethod !== 'SePay QR' || !order.paymentCode) return null;
  const c = sepayConfig();
  return {
    method: 'SePay QR' as const,
    paymentCode: order.paymentCode,
    amount: order.total,
    expiresAt: order.paymentExpiresAt || null,
    qrUrl: buildSePayQrUrl(order),
    bankCode: c.bankCode,
    accountNumber: c.accountNumber,
    accountHolder: c.accountHolder,
    configured: c.qrConfigured && c.webhookConfigured,
  };
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/**
 * Xác thực webhook HMAC-SHA256 của SePay.
 * SePay ký chuỗi `{timestamp}.{rawBody}` và gửi header
 * X-SePay-Signature: sha256={hex}, X-SePay-Timestamp: {unixSeconds}.
 */
export function verifySePaySignature(rawBody: string, signature: string | null, timestamp: string | null, nowMs = Date.now()): boolean {
  const secret = sepayConfig().webhookSecret;
  if (!secret || !signature || !timestamp || !/^\d+$/.test(timestamp)) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(nowMs / 1000) - ts) > 300) return false;
  const expected = `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
  return safeEqual(expected, signature.trim());
}

export function extractPaymentCode(payload: Record<string, unknown>): string | null {
  const prefix = sepayConfig().paymentPrefix;
  const pattern = new RegExp(`\\b${prefix}\\d{3,10}\\b`, 'i');
  for (const key of ['code', 'content', 'description']) {
    const value = typeof payload[key] === 'string' ? payload[key] as string : '';
    const match = value.toUpperCase().match(pattern);
    if (match) return match[0].toUpperCase();
  }
  return null;
}

export function payloadMatchesConfiguredAccount(payload: Record<string, unknown>): boolean {
  const configured = cleanAccount(sepayConfig().accountNumber).toUpperCase();
  if (!configured) return false;
  const candidates = [payload.accountNumber, payload.subAccount]
    .filter((x): x is string => typeof x === 'string')
    .map((x) => cleanAccount(x).toUpperCase())
    .filter(Boolean);
  return candidates.includes(configured);
}
