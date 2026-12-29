import { NextResponse } from 'next/server';
import { createOrder, getOrders, getProducts, nextOrderId, updateOrder } from '@/lib/store';
import type { Order, OrderItem, Product } from '@/lib/types';
import { requireAdmin } from '@/lib/admin-auth';
import { generatePaymentCode, paymentExpiryIso, paymentInfoForOrder, sepayConfig } from '@/lib/sepay';
import { quoteShipping } from '@/lib/shipping';
import { userIdFromBearer } from '@/lib/supabase/server';
import { sendNewOrderPush } from '@/lib/push';

export async function GET(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  try { const orders = await getOrders(); return NextResponse.json({ ok: true, orders, total: orders.length }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); }
}

export async function POST(req: Request) {
  const body = await req.json();
  const { customerName, phone, address, deliveryDate, items, paymentMethod, note } = body as {
    customerName?: string; phone?: string; address?: string; deliveryDate?: string;
    items?: { id: string; qty: number; unit?: string }[]; paymentMethod?: string; note?: string;
  };

  // Validate các trường bắt buộc.
  if (!customerName?.trim()) return NextResponse.json({ ok: false, error: 'Vui lòng nhập tên người mua.' }, { status: 400 });
  if (!/^0\d{8,9}$/.test((phone || '').trim())) return NextResponse.json({ ok: false, error: 'SĐT chưa đúng (10 số, bắt đầu bằng 0).' }, { status: 400 });
  if (!address?.trim()) return NextResponse.json({ ok: false, error: 'Vui lòng nhập địa chỉ giao hàng.' }, { status: 400 });
  if (!deliveryDate) return NextResponse.json({ ok: false, error: 'Vui lòng chọn ngày giao hàng.' }, { status: 400 });
  if (!items?.length) return NextResponse.json({ ok: false, error: 'Giỏ hàng đang trống.' }, { status: 400 });
  const method = (paymentMethod || 'COD') as Order['paymentMethod'];
  if (!['COD', 'Chuyển khoản', 'SePay QR'].includes(method)) {
    return NextResponse.json({ ok: false, error: 'Phương thức thanh toán không hợp lệ.' }, { status: 400 });
  }
  const products = await getProducts();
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
    const isKg = unit.toLowerCase() === 'kg';
    if (isKg ? Math.abs(it.qty * 100 - Math.round(it.qty * 100)) > 1e-9 : !Number.isInteger(it.qty)) {
      return NextResponse.json({ ok: false, error: isKg ? 'Số kg có thể nhập lẻ tối đa 2 chữ số thập phân, ví dụ 2,5kg.' : 'Số lượng theo quả/hộp phải là số nguyên.' }, { status: 400 });
    }
    let price: number;
    if (unit === 'quả') {
      if (!p.sellByFruit && !p.pricePerFruit) return NextResponse.json({ ok: false, error: `${p.name} chưa bán theo quả.` }, { status: 400 });
      // Có giá/quả = giá cố định, không tách đơn. Chưa có giá = 0 tạm thời,
      // tách riêng để shop cân và xác nhận tiền cuối.
      price = p.pricePerFruit || 0;
      // Tồn kho đang tính theo đơn vị gốc (kg) nên không kiểm/trừ kho cho đơn mua theo quả;
      // chủ shop đối soát số quả khi chuẩn bị đơn.
    } else {
      if (unit !== p.unit) return NextResponse.json({ ok: false, error: `Đơn vị không hợp lệ cho ${p.name}.` }, { status: 400 });
      if (it.qty > p.stock) return NextResponse.json({ ok: false, error: `${p.name} chỉ còn ${p.stock} ${p.unit}.` }, { status: 400 });
      price = p.price;
    }
    orderItems.push({ productId: p.id, name: p.name, qty: it.qty, unit, price, total: Math.round(price * it.qty) });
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
  const existingOrders = await getOrders().catch(() => []);
  const createdAt = new Date();
  const order: Order = {
    id: nextOrderId(),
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
      ? generatePaymentCode(existingOrders.map((o) => o.paymentCode || '').filter(Boolean))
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

  const customerId = await userIdFromBearer(req).catch(() => null);
  try { await createOrder(order, customerId); }
  catch (e) {
    const message = (e as Error).message;
    if (message.includes('OUT_OF_STOCK')) return NextResponse.json({ ok: false, error: 'Một mặt hàng vừa hết hoặc không đủ tồn kho. Bạn tải lại trang và thử lại nhé.' }, { status: 409 });
    return NextResponse.json({ ok: false, error: `Không ghi được đơn vào database: ${message}` }, { status: 502 });
  }
  const push = await sendNewOrderPush(order).catch(() => ({ sent: 0, skipped: false }));
  return NextResponse.json({ ok: true, order, database: { ok: true, message: 'Đã ghi đơn vào database.' }, push, payment: paymentInfoForOrder(order) }, { status: 201 });
}

export async function PATCH(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id, status } = await req.json();
  try { const order = await updateOrder(id, { status }); return NextResponse.json({ ok: true, order }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 502 }); }
}
