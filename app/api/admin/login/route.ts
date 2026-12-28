import { NextResponse } from 'next/server';
import {
  adminConfigured,
  checkAdminPassword,
  clearCookieHeader,
  createSessionToken,
  isAdminRequest,
  sessionCookieHeader,
} from '@/lib/admin-auth';

/** GET /api/admin/login — trang /admin hỏi xem phiên hiện tại còn đăng nhập không. */
export async function GET(req: Request) {
  return NextResponse.json({ ok: true, authed: isAdminRequest(req), configured: adminConfigured() });
}

/** POST /api/admin/login { password } — đúng mật khẩu (ADMIN_PASSWORD phía server) thì cấp cookie phiên. */
export async function POST(req: Request) {
  if (!adminConfigured()) {
    return NextResponse.json(
      { ok: false, error: 'Chưa đặt ADMIN_PASSWORD (tối thiểu 8 ký tự) trong biến môi trường của server nên trang quản lý đang khóa.' },
      { status: 503 },
    );
  }
  const body = await req.json().catch(() => ({}));
  if (!checkAdminPassword(body?.password)) {
    return NextResponse.json({ ok: false, error: 'Sai mật khẩu.' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.headers.set('Set-Cookie', sessionCookieHeader(createSessionToken()));
  return res;
}

/** DELETE /api/admin/login — đăng xuất. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.headers.set('Set-Cookie', clearCookieHeader());
  return res;
}
