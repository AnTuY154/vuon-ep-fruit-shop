import { createClient } from '@supabase/supabase-js';
import type { Order } from '@/lib/types';

export function supabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function userIdFromBearer(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const supabase = supabaseAdminClient();
  if (!token || !supabase) return null;
  const { data } = await supabase.auth.getUser(token);
  return data.user?.id || null;
}
export async function saveOrderToSupabase(order: Order, customerId: string | null) {
  const supabase = supabaseAdminClient();
  if (!supabase) return { ok: false, skipped: true, message: 'Chưa cấu hình Supabase.' };
  const { error } = await supabase.from('orders').upsert({
    id: order.id,
    customer_id: customerId,
    customer_name: order.customerName,
    phone: order.phone,
    address: order.address,
    delivery_date: order.deliveryDate || null,
    items: order.items,
    subtotal: order.subtotal,
    shipping_fee: order.shippingFee,
    total: order.total,
    payment_method: order.paymentMethod,
    payment_status: order.paymentStatus,
    payment_code: order.paymentCode || null,
    status: order.status,
    note: order.note || '',
    source: order.source || 'Web',
    created_at: order.createdAt,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' });
  return error ? { ok: false, skipped: false, message: error.message } : { ok: true, skipped: false, message: 'Đã ghi đơn vào Supabase.' };
}
