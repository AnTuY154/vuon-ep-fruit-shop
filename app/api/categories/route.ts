import { NextResponse } from 'next/server';
import { getProducts } from '@/lib/db';
import { getSheetCategories, slugify, type Category } from '@/lib/sheets';

/**
 * GET /api/categories — danh mục dạng {id, name} cho select lọc + form Admin.
 * Ưu tiên đọc tab DanhMuc trong Google Sheet; chưa cấu hình/lỗi → fallback
 * lấy danh mục riêng biệt từ mặt hàng local.
 */
export async function GET() {
  const sheetCats = await getSheetCategories();
  if (sheetCats) {
    return NextResponse.json({ ok: true, categories: sheetCats, source: 'sheet:DanhMuc' });
  }
  const seen = new Map<string, Category>();
  for (const p of getProducts()) {
    const id = slugify(p.category);
    if (!seen.has(id)) seen.set(id, { id, name: p.category });
  }
  return NextResponse.json({ ok: true, categories: [...seen.values()], source: 'local' });
}
