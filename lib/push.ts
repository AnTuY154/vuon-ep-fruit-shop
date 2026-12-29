import * as webpush from 'web-push';
import { supabaseAdminClient } from '@/lib/supabase/server';
import type { Order } from '@/lib/types';
import { formatVND } from '@/lib/types';

function configured() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}
export async function sendNewOrderPush(order: Order) {
  const supabase = supabaseAdminClient();
  if (!supabase || !configured()) return { sent: 0, skipped: true };
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:tuan150419999@gmail.com', process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const { data: subs } = await supabase.from('push_subscriptions').select('id,endpoint,p256dh,auth');
  let sent = 0;
  const errors: { statusCode?: number; message: string }[] = [];
  await Promise.all((subs || []).map(async (sub) => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify({
        title: 'Góc Quả có đơn mới',
        body: `${order.id} · ${order.customerName} · ${formatVND(order.total)} · ${order.paymentMethod}`,
        url: '/admin',
        tag: `order-${order.id}`,
      }), { TTL: 60 * 60, urgency: 'high' });
      sent++;
    } catch (err: any) {
      errors.push({ statusCode: err?.statusCode, message: String(err?.body || err?.message || err).slice(0, 300) });
      if (err?.statusCode === 404 || err?.statusCode === 410) await supabase.from('push_subscriptions').delete().eq('id', sub.id);
    }
  }));
  return { sent, skipped: false, total: (subs || []).length, errors };
}
