import fs from 'fs';
import path from 'path';
import type { Order, Product } from './types';

const dataDir = path.join(process.cwd(), 'data');
function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8')) as T;
  } catch {
    return fallback;
  }
}
function writeJson(file: string, data: unknown) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, file), JSON.stringify(data, null, 2), 'utf8');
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
export function nextOrderId(): string {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const count = getOrders().filter((o) => o.id.includes(date)).length + 1;
  return `VE-${date}-${String(count).padStart(4, '0')}`;
}
