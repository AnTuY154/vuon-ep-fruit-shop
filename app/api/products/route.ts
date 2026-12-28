import { NextResponse } from 'next/server';
import { createProduct, getProducts, slugify } from '@/lib/store';
import type { Product } from '@/lib/types';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET() {
  try { return NextResponse.json({ ok: true, products: await getProducts(), source: 'supabase' }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); }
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

  const existingIds = new Set((await getProducts()).map((p) => p.id));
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

  try {
    const saved = await createProduct(product);
    return NextResponse.json({ ok: true, product: saved, message: 'Đã thêm sản phẩm vào database.' }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message, product }, { status: 502 });
  }
}
