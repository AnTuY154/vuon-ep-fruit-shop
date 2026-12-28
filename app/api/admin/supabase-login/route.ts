import { NextResponse } from 'next/server';
import { createSessionToken, sessionCookieHeader } from '@/lib/admin-auth';
import { supabaseAdminClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  const supabase = supabaseAdminClient();
  if (!supabase) return NextResponse.json({ ok: false, error: 'Chưa cấu hình Supabase phía server.' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const token = String(body?.accessToken || '');
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ ok: false, error: 'Phiên Supabase không hợp lệ.' }, { status: 401 });
  const { data: admin } = await supabase.from('admins').select('user_id,email').eq('user_id', data.user.id).maybeSingle();
  if (!admin) return NextResponse.json({ ok: false, error: 'Tài khoản này chưa được cấp quyền admin Góc Quả.' }, { status: 403 });
  const res = NextResponse.json({ ok: true, email: admin.email });
  res.headers.set('Set-Cookie', sessionCookieHeader(createSessionToken()));
  return res;
}
