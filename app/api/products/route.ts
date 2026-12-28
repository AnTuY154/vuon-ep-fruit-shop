import { NextResponse } from 'next/server';
import { getProducts, saveProducts } from '@/lib/db';
import { appendProductToSheet, getSheetProducts, productSource, slugify } from '@/lib/sheets';
import type { Product } from '@/lib/types';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET() {
  // Ưu tiên lấy mặt hàng từ Google Sheet tab SanPham (Admin yêu cầu).
  // Chưa cấu hình Sheet hoặc Sheet lỗi → fallback về data/products.json local.
  const sheetProducts = await getSheetProducts();
  if (sheetProducts) {
    return NextResponse.json({ ok: true, products: sheetProducts, source: 'sheet:SanPham' });
  }
  return NextResponse.json({ ok: true, products: getProducts(), source: 'local', productSource: productSource() });
}

export async function POST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const body = (await req.json()) as Partial<Product>;
  const name = String(body.name || '').trim();
  const price = Number(body.price);
  const stock = Number(body.stock ?? 0);
  const rating = Number(body.rating ?? 5);
  const images = (Array.isArray(body.images) ? body.images : body.image ? [body.image] : [])
    .map((x) => String(x || '').trim()).filter(Boolean).slice(0, 3);

  if (!name) return NextResponse.json({ ok: false, error: 'Vui lòng nhập tên sản phẩm.' }, { status: 400 });
  if (!Number.isFinite(price) || price <= 0) return NextResponse.json({ ok: false, error: 'Giá bán phải lớn hơn 0.' }, { status: 400 });
  if (!Number.isFinite(stock) || stock < 0) return NextResponse.json({ ok: false, error: 'Tồn kho không hợp lệ.' }, { status: 400 });
  if (!String(body.category || '').trim()) return NextResponse.json({ ok: false, error: 'Vui lòng chọn danh mục.' }, { status: 400 });
  if (!images.length) return NextResponse.json({ ok: false, error: 'Vui lòng tải lên ít nhất 1 ảnh sản phẩm.' }, { status: 400 });
  if (images.some((url) => !/^https?:\/\//i.test(url))) {
    return NextResponse.json({ ok: false, error: 'Link ảnh sản phẩm không hợp lệ.' }, { status: 400 });
  }
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
    return NextResponse.json({ ok: false, error: 'Đánh giá phải từ 0 đến 5.' }, { status: 400 });
  }

  const [sheetProducts, localProducts] = await Promise.all([
    getSheetProducts().catch(() => null),
    Promise.resolve(getProducts()),
  ]);
  const existingIds = new Set([...(sheetProducts || []), ...localProducts].map((p) => p.id));
  const baseId = slugify(String(body.id || name)) || `sp-${Date.now().toString(36)}`;
  let id = baseId;
  for (let i = 2; existingIds.has(id); i++) id = `${baseId}-${i}`;

  const product: Product = {
    id,
    name,
    price,
    unit: String(body.unit || 'kg').trim() || 'kg',
    sellByFruit: Boolean(body.sellByFruit || body.pricePerFruit),
    pricePerFruit: body.pricePerFruit ? Number(body.pricePerFruit) : undefined,
    oldPrice: body.oldPrice ? Number(body.oldPrice) : undefined,
    stock,
    category: String(body.category).trim(),
    origin: String(body.origin || '').trim(),
    season: String(body.season || 'Quanh năm').trim() || 'Quanh năm',
    tag: String(body.tag || '').trim() || undefined,
    emoji: String(body.emoji || '🍎').trim() || '🍎',
    image: images[0],
    images,
    desc: String(body.desc || '').trim(),
    rating,
  };

  // Có Apps Script webhook thì Sheet là nguồn thật: ghi Sheet trước, lỗi thì
  // báo lỗi rõ ràng thay vì chỉ lưu local rồi tưởng đã lên shop.
  if (process.env.GOOGLE_SHEET_WEBHOOK_URL) {
    const sheet = await appendProductToSheet(product);
    if (!sheet.ok) {
      return NextResponse.json({ ok: false, error: sheet.message, product }, { status: 502 });
    }
    try {
      saveProducts([product, ...localProducts.filter((p) => p.id !== product.id)]);
    } catch { /* Sheet đã ghi thành công; local chỉ là cache tạm. */ }
    return NextResponse.json({ ok: true, product, sheet }, { status: 201 });
  }

  saveProducts([product, ...localProducts]);
  return NextResponse.json({
    ok: true,
    product,
    sheet: { ok: false, message: 'Chưa cấu hình Apps Script webhook — sản phẩm mới chỉ lưu local.' },
  }, { status: 201 });
}
