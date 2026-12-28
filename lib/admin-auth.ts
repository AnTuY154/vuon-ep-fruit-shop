import { createHmac, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

/**
 * Xác thực admin phía server.
 *
 * Trước đây mật khẩu admin kiểm tra ở trình duyệt (hardcode trong
 * app/admin/page.tsx) nên ai mở trang cũng xem được mật khẩu, và các API
 * quản trị (danh sách đơn kèm tên/SĐT/địa chỉ khách, đổi trạng thái đơn,
 * thêm/sửa/xóa mặt hàng) không hề có khóa.
 *
 * Nay: mật khẩu chỉ nằm ở biến môi trường ADMIN_PASSWORD phía server.
 * Đăng nhập đúng thì server cấp cookie httpOnly chứa token ký HMAC
 * (hết hạn sau 7 ngày); mọi API quản trị kiểm tra cookie này.
 * Chưa đặt ADMIN_PASSWORD thì đăng nhập bị khóa hẳn (fail-closed),
 * không còn mật khẩu mặc định.
 */

export const ADMIN_COOKIE = 've-admin-session';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

function adminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

export function adminConfigured(): boolean {
  return adminPassword().length >= 8;
}

function sign(payload: string): string {
  return createHmac('sha256', adminPassword()).update(payload).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function checkAdminPassword(candidate: unknown): boolean {
  if (!adminConfigured() || typeof candidate !== 'string' || !candidate) return false;
  return safeEqual(candidate, adminPassword());
}

/** Token phiên: "<hạn dùng epoch ms>.<chữ ký HMAC của hạn dùng>". */
export function createSessionToken(now = Date.now()): string {
  const exp = String(now + SESSION_MS);
  return `${exp}.${sign(exp)}`;
}

export function isValidSessionToken(token: string | undefined | null, now = Date.now()): boolean {
  if (!adminConfigured() || !token) return false;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return false;
  const exp = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^\d+$/.test(exp) || Number(exp) <= now) return false;
  return safeEqual(sig, sign(exp));
}

export function isAdminRequest(req: Request): boolean {
  const cookie = req.headers.get('cookie') || '';
  for (const part of cookie.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === ADMIN_COOKIE) {
      return isValidSessionToken(decodeURIComponent(part.slice(eq + 1).trim()));
    }
  }
  return false;
}

export function unauthorized(): NextResponse {
  return NextResponse.json(
    { ok: false, error: 'Chưa đăng nhập admin.' },
    { status: 401 },
  );
}

/** Trả về response 401 nếu chưa đăng nhập admin, null nếu đã đăng nhập. */
export function requireAdmin(req: Request): NextResponse | null {
  return isAdminRequest(req) ? null : unauthorized();
}

export function sessionCookieHeader(token: string): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${ADMIN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${secure}`;
}

export function clearCookieHeader(): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
