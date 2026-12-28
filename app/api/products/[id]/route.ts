import { NextResponse } from 'next/server';
import { getProducts, saveProducts } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';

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
