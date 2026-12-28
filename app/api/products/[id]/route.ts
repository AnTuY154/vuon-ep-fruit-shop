import { NextResponse } from 'next/server';
import { getProducts, saveProducts } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';
import { updateSheetPricePerFruit } from '@/lib/sheets';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (!Object.prototype.hasOwnProperty.call(body, 'pricePerFruit')) {
    return NextResponse.json({ ok: false, error: 'Thiếu giá theo quả.' }, { status: 400 });
  }
  const raw = body.pricePerFruit;
  const pricePerFruit = raw === null || raw === '' || Number(raw) === 0 ? null : Number(raw);
  if (pricePerFruit !== null && (!Number.isFinite(pricePerFruit) || pricePerFruit < 0)) {
    return NextResponse.json({ ok: false, error: 'Giá theo quả phải là số tiền hợp lệ.' }, { status: 400 });
  }

  // Sản phẩm thật đang nằm ở Google Sheet: ghi cột Q qua Apps Script trước.
  // Nếu Sheet ghi lỗi thì báo lỗi rõ, không báo thành công giả.
  if (process.env.GOOGLE_SHEET_WEBHOOK_URL) {
    const sheet = await updateSheetPricePerFruit(id, pricePerFruit);
    if (!sheet.ok) return NextResponse.json({ ok: false, error: sheet.message, sheet }, { status: 502 });
    const list = getProducts();
    const i = list.findIndex((p) => p.id === id);
    if (i >= 0) {
      list[i] = { ...list[i], pricePerFruit: pricePerFruit || undefined };
      try { saveProducts(list); } catch {}
    }
    return NextResponse.json({
      ok: true,
      product: { id, pricePerFruit: pricePerFruit || undefined },
      sheet,
      message: pricePerFruit
        ? `Đã bật bán theo quả với giá dự kiến ${pricePerFruit.toLocaleString('vi-VN')}đ/quả.`
        : 'Đã tắt bán theo quả cho mặt hàng này.',
    });
  }

  const list = getProducts();
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return NextResponse.json({ ok: false, error: 'Không tìm thấy mặt hàng.' }, { status: 404 });
  list[i] = { ...list[i], pricePerFruit: pricePerFruit || undefined };
  saveProducts(list);
  return NextResponse.json({ ok: true, product: list[i], message: 'Đã cập nhật giá theo quả ở dữ liệu local.' });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  const body = await req.json();
  const list = getProducts();
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return NextResponse.json({ ok: false, error: 'Không tìm thấy mặt hàng.' }, { status: 404 });
  list[i] = { ...list[i], ...body, id };
  saveProducts(list);
  return NextResponse.json({ ok: true, product: list[i] });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  const list = getProducts().filter((p) => p.id !== id);
  saveProducts(list);
  return NextResponse.json({ ok: true });
}
