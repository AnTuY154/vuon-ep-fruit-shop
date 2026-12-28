import fs from 'fs';
import path from 'path';
import type { Order, Product } from './types';

const dataDir = path.join(process.cwd(), 'data');
// Vercel Serverless chỉ cho ghi vào /tmp — thư mục data/ của repo là read-only
// nên ghi file thất bại sẽ làm sập API (lỗi đặt hàng trên bản Vercel).
// Ghi thử data/ trước, thất bại thì ghi /tmp, vẫn thất bại thì bỏ qua (đơn đã
// ghi vào Google Sheet qua webhook nên không mất đơn).
const tmpDir = path.join('/tmp', 'vuon-ep-data');
function readJson<T>(file: string, fallback: T): T {
  for (const dir of [dataDir, tmpDir]) {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as T;
    } catch { /* thử chỗ khác */ }
  }
  return fallback;
}
function writeJson(file: string, data: unknown) {
  const text = JSON.stringify(data, null, 2);
  for (const dir of [dataDir, tmpDir]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, file), text, 'utf8');
      return;
    } catch (e) {
      console.warn(`[db] không ghi được ${path.join(dir, file)}:`, (e as Error).message);
    }
  }
}

export function getProducts(): Product[] {
  return readJson<Product[]>('products.json', []).map((p) => {
    const images = (p.images?.length ? p.images : p.image ? [p.image] : []).filter(Boolean);
    return { ...p, images, image: images[0] || p.image || '' };
  });
}
export function saveProducts(list: Product[]) {
  writeJson('products.json', list);
}
export function getOrders(): Order[] {
  return readJson<Order[]>('orders.json', []);
}
export function saveOrders(list: Order[]) {
  writeJson('orders.json', list);
}
export function nextOrderId(existingIds: Iterable<string> = []): string {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const existing = new Set([...getOrders().map((o) => o.id), ...existingIds]);
  // Hậu tố ngẫu nhiên 6 số thay bộ đếm local: trên Vercel mỗi instance có /tmp
  // riêng nên bộ đếm theo file local có thể sinh trùng mã đơn giữa các instance.
  for (let attempt = 0; attempt < 50; attempt++) {
    const suffix = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
    const id = `VE-${date}-${suffix}`;
    if (!existing.has(id)) return id;
  }
  return `VE-${date}-${Date.now().toString().slice(-6)}`;
}
