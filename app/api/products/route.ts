import { NextResponse } from 'next/server';
import { getProducts, saveProducts } from '@/lib/db';
import type { Product } from '@/lib/types';

export async function GET() {
  return NextResponse.json({ ok: true, products: getProducts() });
}

export async function POST(req: Request) {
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
    oldPrice: body.oldPrice ? Number(body.oldPrice) : undefined,
    stock: Number(body.stock ?? 0),
    category: body.category || 'Trái cây theo mùa',
    origin: body.origin || '',
    season: body.season || 'Quanh năm',
    tag: body.tag || undefined,
    emoji: body.emoji || '🍎',
    image: body.image || '',
    desc: body.desc || '',
    rating: Number(body.rating ?? 5),
  };
  list.unshift(product);
  saveProducts(list);
  return NextResponse.json({ ok: true, product }, { status: 201 });
}
