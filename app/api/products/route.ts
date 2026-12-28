import { NextResponse } from 'next/server';
import { getProducts, saveProducts } from '@/lib/db';
import { getSheetProducts, productSource } from '@/lib/sheets';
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
  if (!body.name || !body.price) {
    return NextResponse.json({ ok: false, error: 'Thiếu tên hoặc giá.' }, { status: 400 });
  }
  const list = getProducts();
  const product: Product = {
    id: body.id || body.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36),
    name: body.name,
    price: Number(body.price),
    unit: body.unit || 'kg',
    pricePerFruit: body.pricePerFruit ? Number(body.pricePerFruit) : undefined,
    oldPrice: body.oldPrice ? Number(body.oldPrice) : undefined,
    stock: Number(body.stock ?? 0),
    category: body.category || 'Trái cây theo mùa',
    origin: body.origin || '',
    season: body.season || 'Quanh năm',
    tag: body.tag || undefined,
    emoji: body.emoji || '🍎',
    image: body.image || '',
    images: (Array.isArray(body.images) ? body.images : body.image ? [body.image] : []).filter(Boolean).slice(0, 3),
    desc: body.desc || '',
    rating: Number(body.rating ?? 5),
  };
  list.unshift(product);
  saveProducts(list);
  return NextResponse.json({ ok: true, product }, { status: 201 });
}
