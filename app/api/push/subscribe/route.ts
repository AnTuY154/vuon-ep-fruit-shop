import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdminClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const supabase = supabaseAdminClient();
  if (!supabase) return NextResponse.json({ ok: false, error: 'Chưa cấu hình Supabase phía server.' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const sub = body?.subscription;
  const endpoint = String(sub?.endpoint || '');
  const p256dh = String(sub?.keys?.p256dh || '');
  const auth = String(sub?.keys?.auth || '');
  if (!endpoint.startsWith('https://') || !p256dh || !auth) return NextResponse.json({ ok: false, error: 'Subscription thông báo không hợp lệ.' }, { status: 400 });
  let adminUserId: string | null = null;
  const token = String(body?.accessToken || '');
  if (token) {
    const { data } = await supabase.auth.getUser(token);
    if (data.user) {
      const { data: admin } = await supabase.from('admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
      if (admin) adminUserId = data.user.id;
    }
  }
  const { error } = await supabase.from('push_subscriptions').upsert({
    admin_user_id: adminUserId,
    endpoint, p256dh, auth,
    user_agent: req.headers.get('user-agent') || '',
    updated_at: new Date().toISOString(),
  }, { onConflict: 'endpoint' });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const supabase = supabaseAdminClient();
  if (!supabase) return NextResponse.json({ ok: false, error: 'Chưa cấu hình Supabase.' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  if (body?.endpoint) await supabase.from('push_subscriptions').delete().eq('endpoint', String(body.endpoint));
  return NextResponse.json({ ok: true });
}
