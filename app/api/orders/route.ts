import { NextResponse } from 'next/server';
import { getOrders, getProducts, nextOrderId, saveOrders, saveProducts } from '@/lib/db';
import { appendOrderToSheet, getSheetOrders, getSheetProducts, updateSheetOrderStatus } from '@/lib/sheets';
import type { Order, OrderItem, Product } from '@/lib/types';
import { requireAdmin } from '@/lib/admin-auth';
import { generatePaymentCode, paymentExpiryIso, paymentInfoForOrder, sepayConfig } from '@/lib/sepay';
import { quoteShipping } from '@/lib/shipping';
import { saveOrderToSupabase, userIdFromBearer } from '@/lib/supabase/server';
import { sendNewOrderPush } from '@/lib/push';

/** Danh mục bán thật: Sheet (tab SanPham) đè local theo id, món chỉ có local vẫn giữ. */
async function getCatalog(): Promise<Product[]> {
  const local = getProducts();
  const sheet = await getSheetProducts();
  if (!sheet) return local;
  const ids = new Set(sheet.map((p) => p.id));
  return [...sheet, ...local.filter((p) => !ids.has(p.id))];
}

export async function GET(req: Request) {
  // Danh sách đơn chứa tên/SĐT/địa chỉ khách — chỉ admin đăng nhập mới xem được.
  const denied = requireAdmin(req); if (denied) return denied;
  // Đơn ghi vào Sheet mới là bản bền trên Vercel (file local chỉ là /tmp tạm
  // nên có thể mất khi đổi instance). Gộp cả 2 nguồn, trùng mã thì lấy bản local.
  const [local, sheet] = await Promise.all([Promise.resolve(getOrders()), getSheetOrders()]);
  const seen = new Set(local.map((o) => o.id));
  const orders = [...local, ...sheet.filter((o) => !seen.has(o.id))]
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  return NextResponse.json({ ok: true, orders, total: orders.length });
}

export async function POST(req: Request) {
  const body = await req.json();
  const { customerName, phone, address, deliveryDate, items, paymentMethod, note } = body as {
    customerName?: string; phone?: string; address?: string; deliveryDate?: string;
    items?: { id: string; qty: number; unit?: string }[]; paymentMethod?: string; note?: string;
  };

  // Validate các trường bắt buộc — đúng như cột Sheet yêu cầu.
  if (!customerName?.trim()) return NextResponse.json({ ok: false, error: 'Vui lòng nhập tên người mua.' }, { status: 400 });
  if (!/^0\d{8,9}$/.test((phone || '').trim())) return NextResponse.json({ ok: false, error: 'SĐT chưa đúng (10 số, bắt đầu bằng 0).' }, { status: 400 });
  if (!address?.trim()) return NextResponse.json({ ok: false, error: 'Vui lòng nhập địa chỉ giao hàng.' }, { status: 400 });
  if (!deliveryDate) return NextResponse.json({ ok: false, error: 'Vui lòng chọn ngày giao hàng.' }, { status: 400 });
  if (!items?.length) return NextResponse.json({ ok: false, error: 'Giỏ hàng đang trống.' }, { status: 400 });
  const method = (paymentMethod || 'COD') as Order['paymentMethod'];
  if (!['COD', 'Chuyển khoản', 'SePay QR'].includes(method)) {
    return NextResponse.json({ ok: false, error: 'Phương thức thanh toán không hợp lệ.' }, { status: 400 });
  }
  const products = await getCatalog();
  if (method === 'SePay QR' && items.some((x) => {
    const p = products.find((product) => product.id === x.id);
    return (x.unit || '').trim() === 'quả' && p && !p.pricePerFruit;
  })) {
    return NextResponse.json(
      { ok: false, error: 'Đơn có phần mua theo quả chưa có giá cố định, cần shop cân và xác nhận tiền cuối trước. Bạn chọn COD/chuyển khoản sau xác nhận, hoặc gọi/Zalo shop 0398 431 529 nhé.' },
      { status: 400 },
    );
  }
  if (method === 'SePay QR') {
    const cfg = sepayConfig();
    if (!cfg.qrConfigured || !cfg.webhookConfigured) {
      return NextResponse.json(
        { ok: false, error: 'Thanh toán SePay QR đang được cấu hình. Bạn chọn COD hoặc liên hệ shop nhé.' },
        { status: 503 },
      );
    }
  }

  const orderItems: OrderItem[] = [];
  for (const it of items) {
    if (!Number.isFinite(it.qty) || it.qty <= 0) {
      return NextResponse.json({ ok: false, error: 'Số lượng mặt hàng không hợp lệ.' }, { status: 400 });
    }
    const p = products.find((x) => x.id === it.id);
    if (!p) return NextResponse.json({ ok: false, error: `Mặt hàng không còn bán: ${it.id}` }, { status: 400 });
    // Đơn vị khách chọn: đơn vị gốc (kg/hộp...) hoặc "quả" khi món đó có giá/quả.
    // Giá lấy từ dữ liệu của shop (không tin giá client gửi lên).
    const unit = (it.unit || p.unit).trim();
    let price: number;
    if (unit === 'quả') {
      if (!p.sellByFruit && !p.pricePerFruit) return NextResponse.json({ ok: false, error: `${p.name} chưa bán theo quả.` }, { status: 400 });
      // Có giá/quả = giá cố định, không tách đơn. Chưa có giá = 0 tạm thời,
      // tách riêng để shop cân và xác nhận tiền cuối.
      price = p.pricePerFruit || 0;
      // Tồn kho đang tính theo đơn vị gốc (kg) nên không kiểm/trừ kho cho đơn mua theo quả;
      // chủ shop đối soát số quả trong Sheet.
    } else {
      if (unit !== p.unit) return NextResponse.json({ ok: false, error: `Đơn vị không hợp lệ cho ${p.name}.` }, { status: 400 });
      if (it.qty > p.stock) return NextResponse.json({ ok: false, error: `${p.name} chỉ còn ${p.stock} ${p.unit}.` }, { status: 400 });
      price = p.price;
    }
    orderItems.push({ productId: p.id, name: p.name, qty: it.qty, unit, price, total: price * it.qty });
  }
  const fruitItems = orderItems.filter((x) => x.unit === 'quả' && !x.price);
  const regularItems = orderItems.filter((x) => !fruitItems.includes(x));
  const regularSubtotal = regularItems.reduce((s, x) => s + x.total, 0);
  const fruitEstimatedTotal = fruitItems.reduce((s, x) => s + x.total, 0);
  const requiresWeightConfirmation = fruitItems.length > 0;
  if (requiresWeightConfirmation && method === 'SePay QR') {
    return NextResponse.json(
      { ok: false, error: 'Đơn có phần mua theo quả chưa có giá cố định, cần shop cân và xác nhận tiền cuối trước. Bạn chọn COD/chuyển khoản sau xác nhận, hoặc gọi/Zalo shop 0398 431 529 nhé.' },
      { status: 400 },
    );
  }
  const subtotal = orderItems.reduce((s, x) => s + x.total, 0);
  // Phí ship tính phía server theo địa chỉ khách nhập: miễn phí 5km đầu,
  // ngoài 5km tính 5.000đ/km vượt. Không tin phí ship client gửi lên.
  let shipping;
  try {
    shipping = await quoteShipping(address);
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 400 });
  }
  const shippingFee = shipping.shippingFee;
  // Đọc đơn Sheet để tránh trùng mã đơn/mã thanh toán giữa các instance Vercel.
  const sheetOrders = await getSheetOrders().catch(() => []);
  const localOrders = getOrders();
  const createdAt = new Date();
  const order: Order = {
    id: nextOrderId(sheetOrders.map((o) => o.id)),
    createdAt: createdAt.toISOString(),
    deliveryDate,
    customerName: customerName.trim(),
    phone: phone.trim(),
    address: address.trim(),
    items: orderItems,
    totalQty: orderItems.reduce((s, x) => s + x.qty, 0),
    subtotal,
    regularSubtotal,
    fruitEstimatedTotal,
    requiresWeightConfirmation,
    shippingFee,
    shippingDistanceKm: shipping.distanceKm,
    shippingMatchedAddress: shipping.matchedAddress,
    total: subtotal + shippingFee,
    paymentMethod: method,
    // Đơn mới luôn là 'Chưa thanh toán' — kể cả Chuyển khoản / SePay QR.
    // Chỉ webhook SePay đã xác thực HMAC + khớp mã/số tiền, hoặc admin xác nhận
    // tay, mới đổi sang 'Đã thanh toán'.
    paymentStatus: 'Chưa thanh toán',
    paymentCode: method === 'SePay QR'
      ? generatePaymentCode([...localOrders, ...sheetOrders].map((o) => o.paymentCode || '').filter(Boolean))
      : undefined,
    paymentExpiresAt: method === 'SePay QR' ? paymentExpiryIso(createdAt) : undefined,
    status: 'Mới',
    note: [
      (note || '').trim(),
      requiresWeightConfirmation
        ? `[Theo quả cần cân/xác nhận: ${fruitItems.map((x) => `${x.name} × ${x.qty} quả · chưa có giá cố định`).join('; ')} · Gọi/Zalo khách xác nhận trước khi giao/thu phần này]`
        : '',
      regularItems.length && requiresWeightConfirmation
        ? `[Phần giá đã chốt: ${regularItems.map((x) => `${x.name} × ${x.qty} ${x.unit} · ${x.total.toLocaleString('vi-VN')}đ`).join('; ')} · Tiền hàng đã chốt ${regularSubtotal.toLocaleString('vi-VN')}đ]`
        : '',
      `[Ship ${shipping.distanceKm.toLocaleString('vi-VN')}km · ${shippingFee.toLocaleString('vi-VN')}đ]`,
    ].filter(Boolean).join(' '),
    source: 'Web',
  };

  // 1) Lưu local + trừ tồn kho (trên Vercel ghi file có thể thất bại — đã xử lý
  //    trong lib/db.ts: ghi /tmp, không được thì bỏ qua; đơn vẫn ghi vào Sheet ở bước 2)
  const orders = localOrders;
  orders.push(order);
  try {
    saveOrders(orders);
    // Chỉ trừ kho cho đơn mua theo đơn vị gốc (kg/hộp...); đơn mua theo quả không trừ kho kg.
    const local = getProducts();
    saveProducts(local.map((p) => {
      const sold = orderItems.find((x) => x.productId === p.id && x.unit === p.unit);
      return sold ? { ...p, stock: Math.max(0, p.stock - sold.qty) } : p;
    }));
  } catch (e) {
    console.warn('[orders] lưu local thất bại, đơn vẫn ghi vào Sheet:', (e as Error).message);
  }

  // 2) Ghi vào Google Sheet qua Apps Script (đơn SePay kèm mã thanh toán cột R).
  const sheet = await appendOrderToSheet(order);
  const customerId = await userIdFromBearer(req).catch(() => null);
  const supabase = await saveOrderToSupabase(order, customerId).catch((e) => ({ ok: false, skipped: false, message: (e as Error).message }));
  const push = await sendNewOrderPush(order).catch(() => ({ sent: 0, skipped: false }));
  return NextResponse.json({ ok: true, order, sheet, supabase, push, payment: paymentInfoForOrder(order) }, { status: 201 });
}

export async function PATCH(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id, status } = await req.json();
  const orders = getOrders();
  let o = orders.find((x) => x.id === id);
  if (!o) {
    // Đơn chỉ có trên Sheet (chưa có bản local): đưa vào local để giữ trạng thái mới.
    const sheet = await getSheetOrders();
    const so = sheet.find((x) => x.id === id);
    if (!so) return NextResponse.json({ ok: false, error: 'Không tìm thấy đơn.' }, { status: 404 });
    o = so;
    orders.push(o);
  }
  if (status) o.status = status;
  // Ghi trạng thái vào Sheet (nguồn bền); file local trên Vercel chỉ là /tmp tạm.
  const sheetUpdated = status ? await updateSheetOrderStatus(id, status) : false;
  try { saveOrders(orders); } catch (e) { console.warn('[orders] lưu local thất bại:', (e as Error).message); }
  return NextResponse.json({ ok: true, order: o, sheetUpdated });
}
