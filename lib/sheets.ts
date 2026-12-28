import type { Order } from './types';

/**
 * Ghi đơn vào Google Sheet.
 * HIỆN TẠI (theo yêu cầu của Anh): mặc định THÀNH CÔNG (mock).
 * - Đơn luôn được lưu local vào data/orders.json (để /admin xem được ngay).
 * - Nếu Anh đã điền GOOGLE_SHEET_WEBHOOK_URL (Apps Script Web App, thì hàm này POST đơn sang đó để ghi vào Sheet thật.
 * - Nếu Anh điền GOOGLE_SHEET_ID + Service Account (cách nâng cao) thì dùng Sheets API.
 * Anh sẽ tạo phần Cài đặt sau — lúc đó chỉ cần sửa file này + /admin, không đổi API.
 */
export type SheetResult = {
  mode: 'mock' | 'webhook' | 'sheets-api';
  status: 'success' | 'failed';
  message: string;
};

export async function appendOrderToSheet(order: Order): Promise<SheetResult> {
  const webhook = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (webhook) {
    try {
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order, sheetTab: process.env.GOOGLE_SHEET_TAB || 'DonHang' }),
      });
      if (!res.ok) throw new Error(`Webhook trả ${res.status}`);
      return { mode: 'webhook', status: 'success', message: 'Đã ghi vào Google Sheet thật qua Apps Script.' };
    } catch (e) {
      // Không làm hỏng đơn hàng vì Sheet lỗi: đơn đã lưu local, báo rõ để admin xử lý.
      return { mode: 'webhook', status: 'failed', message: `Ghi Sheet thật thất bại (${(e as Error).message}) — đơn đã lưu local, xem ở /admin.` };
    }
  }
  if (process.env.GOOGLE_SHEET_ID && process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL) {
    // TODO (setting sau): gọi Sheets API values.append với Service Account.
    // Giữ mock-success để không chặn đơn hàng khi chưa cấu hình xong.
    return { mode: 'sheets-api', status: 'success', message: 'Đã cấu hình Sheet ID — đang dùng chế độ chờ Sheets API. Đơn đã lưu local.' };
  }
  return {
    mode: 'mock',
    status: 'success',
    message: 'Chưa cấu hình Google Sheet thật — đơn đã lưu local và sẽ ghi vào Sheet khi Anh điền Cài đặt.',
  };
}

export function sheetStatus() {
  if (process.env.GOOGLE_SHEET_WEBHOOK_URL) return { configured: true, mode: 'webhook', label: 'Đã nối Google Sheet thật (Apps Script Webhook)' };
  if (process.env.GOOGLE_SHEET_ID) return { configured: true, mode: 'sheets-api', label: 'Đã nhập Sheet ID — chờ hoàn thiện Sheets API' };
  return { configured: false, mode: 'mock', label: 'Chưa cấu hình — đang ở chế độ tạm (mock thành công), đơn lưu local' };
}

/* ------------------------------------------------------------------ */
/* Đơn hàng từ Sheet — tab DonHang (trang Admin đọc qua /api/orders)   */
/* Đơn đặt từ shop ghi vào Sheet qua Apps Script webhook; trên Vercel   */
/* file local chỉ là /tmp tạm nên Admin phải đọc đơn từ Sheet mới thấy. */
/* ------------------------------------------------------------------ */

/** "02/12/2026" + "15:04:05" -> ISO. Không parse được thì trả null. */
function parseSheetDateTime(dateStr: string, timeStr: string): string | null {
  const m = String(dateStr || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m;
  const t = String(timeStr || '00:00:00').trim().split(':');
  // Giờ Sheet là giờ Việt Nam (UTC+7) — trừ 7h để ra mốc UTC đúng.
  const ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(t[0] || 0) - 7, Number(t[1] || 0), Number(t[2] || 0));
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function rowToOrder(row: string[]): Order | null {
  const [id, date, time, customerName, phone, address, deliveryDate, itemsStr,
    totalQty, unitPrice, itemTotals, total, paymentMethod, paymentStatus, status, note, source,
    paymentCode, paymentExpiresAt, paymentTransactionId, paidAmount, paidAt] = row;
  if (!id || !customerName) return null;
  const createdAt = parseSheetDateTime(date, time) || new Date().toISOString();
  // "Thành tiền từng món" = tiền hàng, "Tổng tiền" = tiền hàng + ship.
  const itemsTotal = toNum(itemTotals, 0);
  const grandTotal = toNum(total, 0);
  return {
    id: String(id).trim(),
    createdAt,
    deliveryDate: String(deliveryDate || '').trim(),
    customerName: String(customerName).trim(),
    phone: String(phone || '').trim(),
    address: String(address || '').trim(),
    // Cột "Mặt hàng" trong Sheet là chuỗi gộp — hiện nguyên chuỗi làm 1 dòng.
    items: [{ productId: '', name: String(itemsStr || '').trim(), qty: toNum(totalQty, 0), unit: '', price: toNum(unitPrice, 0), total: itemsTotal }],
    totalQty: toNum(totalQty, 0),
    subtotal: itemsTotal,
    shippingFee: Math.max(0, grandTotal - itemsTotal),
    total: grandTotal,
    paymentMethod: (String(paymentMethod || 'COD').trim() as Order['paymentMethod']) || 'COD',
    paymentStatus: (String(paymentStatus || 'Chưa thanh toán').trim() as Order['paymentStatus']) || 'Chưa thanh toán',
    paymentCode: String(paymentCode || '').trim().toUpperCase() || undefined,
    paymentExpiresAt: String(paymentExpiresAt || '').trim() || undefined,
    paymentTransactionId: String(paymentTransactionId || '').trim() || undefined,
    paidAmount: toNum(paidAmount, 0) > 0 ? toNum(paidAmount, 0) : undefined,
    paidAt: String(paidAt || '').trim() || undefined,
    status: (String(status || 'Mới').trim() as Order['status']) || 'Mới',
    note: String(note || '').trim(),
    source: 'Web',
  };
}

/** Đọc đơn từ tab DonHang qua gviz CSV. Trả [] khi chưa cấu hình/lỗi. */
/** Đổi trạng thái đơn trong tab DonHang qua Apps Script webhook.
 *  Trả true khi webhook xác nhận đã cập nhật. Cần Mã.gs hỗ trợ action 'updateStatus'. */
export async function updateSheetOrderStatus(id: string, status: string): Promise<boolean> {
  const url = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'updateStatus', id, status }),
    });
    if (!res.ok) return false;
    const d = await res.json().catch(() => ({}));
    return d.ok === true || d.updated === true;
  } catch {
    return false;
  }
}

export async function updateSheetPaymentStatus(id: string, paymentStatus: string): Promise<boolean> {
  const url = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'updatePaymentStatus', id, paymentStatus }),
    });
    if (!res.ok) return false;
    const d = await res.json().catch(() => ({}));
    return d.ok === true || d.updated === true;
  } catch {
    return false;
  }
}

export type SheetSePayResult = {
  ok: boolean;
  matched: boolean;
  duplicate?: boolean;
  amountMismatch?: boolean;
  orderId?: string;
  paymentStatus?: string;
  message?: string;
};

/**
 * Ghi giao dịch SePay vào Sheet qua Apps Script action `recordSePayPayment`.
 * Apps Script là lớp bền vững: tìm đơn theo cột R (Mã thanh toán), chống trùng
 * theo cột T (Mã giao dịch SePay), kiểm tra số tiền rồi mới ghi cột N/U/V.
 * Trả null khi chưa cấu hình webhook hoặc Apps Script chưa hỗ trợ action này.
 */
export async function recordSheetSePayPayment(input: {
  paymentCode: string;
  transactionId: string;
  amount: number;
  paidAt: string;
}): Promise<SheetSePayResult | null> {
  const url = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (!url) return null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'recordSePayPayment', ...input }),
    });
    if (!res.ok) return null;
    const d = await res.json().catch(() => null);
    if (!d || typeof d !== 'object' || !('matched' in d)) return null;
    return {
      ok: d.ok === true,
      matched: d.matched === true,
      duplicate: d.duplicate === true,
      amountMismatch: d.amountMismatch === true,
      orderId: typeof d.orderId === 'string' ? d.orderId : undefined,
      paymentStatus: typeof d.paymentStatus === 'string' ? d.paymentStatus : undefined,
      message: typeof d.message === 'string' ? d.message : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSheetOrders(): Promise<Order[]> {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) return [];
  try {
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=DonHang`;
    const res = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': BROWSER_UA } });
    if (!res.ok) return [];
    return parseCsv(await res.text()).slice(1).map(rowToOrder).filter((o): o is Order => !!o);
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Mặt hàng từ Sheet — tab SanPham (trang Admin gọi /api/products)    */
/* ------------------------------------------------------------------ */

import type { Product } from './types';

/** Thứ tự cột trong tab SanPham — 1 dòng = 1 mặt hàng. */
export const SANPHAM_COLUMNS = [
  'ID', 'Tên', 'Giá (VND)', 'Đơn vị', 'Giá cũ (VND)', 'Tồn kho', 'Danh mục',
  'Xuất xứ', 'Mùa', 'Nhãn', 'Emoji', 'Ảnh 1 (URL)', 'Ảnh 2 (URL)', 'Ảnh 3 (URL)', 'Mô tả', 'Đánh giá',
  'Giá/quả (VND)', 'Bán theo quả',
];

function rowToProduct(row: (string | number | null)[]): Product | null {
  const [id, name, price, unit, oldPrice, stock, category, origin, season, tag, emoji, img1, img2, img3, desc, rating, pricePerFruit, sellByFruit] = row;
  const images = [img1, img2, img3].map((u) => String(u || '').trim()).filter(Boolean);
  const image = images[0] || '';
  if (!name || !price) return null;
  const slug = String(id || name).trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return {
    id: slug || `sp-${Date.now().toString(36)}`,
    name: String(name).trim(),
    price: toNum(price, 0),
    unit: String(unit || 'kg').trim(),
    pricePerFruit: toNum(pricePerFruit, 0) > 0 ? toNum(pricePerFruit, 0) : undefined,
    sellByFruit: ['có', 'co', 'true', '1', 'yes'].includes(String(sellByFruit || '').trim().toLowerCase()) || toNum(pricePerFruit, 0) > 0,
    oldPrice: oldPrice ? toNum(oldPrice) : undefined,
    stock: toNum(stock, 0),
    category: String(category || 'Trái cây theo mùa').trim(),
    origin: String(origin || '').trim(),
    season: String(season || 'Quanh năm').trim(),
    tag: tag ? String(tag).trim() : undefined,
    emoji: String(emoji || '🍎').trim(),
    image,
    images,
    desc: String(desc || '').trim(),
    rating: toNum(rating, 5),
  };
}

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

/** Parse CSV của Google Sheets (ô có dấu phẩy được bọc trong "...", "" là dấu "). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', inQ = false;
  const pushCell = () => { row.push(cur); cur = ''; };
  const pushRow = () => { pushCell(); rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') pushCell();
    else if (ch === '\n') pushRow();
    else if (ch !== '\r') cur += ch;
  }
  if (cur !== '' || row.length) pushRow();
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Số kiểu VN: "4,9" -> 4.9, "85.000" -> 85000. */
function toNum(v: unknown, fallback = 0): number {
  const cleaned = String(v ?? '').trim().replace(/[^\d.,-]/g, '');
  const n = Number(cleaned.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

/** Đọc tab SanPham qua gviz dạng CSV (chỉ cần Sheet chia sẻ "Bất kỳ ai có link đều xem được").
 *  Lưu ý: endpoint gviz JSON bị Google chặn với UA mặc định của server, nên dùng
 *  bản CSV + giả UA trình duyệt — đã kiểm chứng đọc được Sheet công khai. */
async function fetchViaGviz(sheetId: string): Promise<Product[] | null> {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=SanPham`;
  const res = await fetch(url, { next: { revalidate: 60 }, headers: { 'User-Agent': BROWSER_UA } });
  if (!res.ok) return null;
  const rows = parseCsv(await res.text()).slice(1); // bỏ hàng tiêu đề
  return rows.map(rowToProduct).filter((p): p is Product => !!p);
}

/** Đọc tab SanPham qua Apps Script Web App (GET ?action=products). */
async function fetchViaWebhook(webhook: string): Promise<Product[] | null> {
  const sep = webhook.includes('?') ? '&' : '?';
  const res = await fetch(`${webhook}${sep}action=products`, { next: { revalidate: 60 } });
  if (!res.ok) return null;
  const data = await res.json();
  const rows: any[] = Array.isArray(data) ? data : data.products || [];
  if (!rows.length) return null;
  // Apps Script có thể trả mảng object (theo tên cột) hoặc mảng row (theo thứ tự cột).
  if (typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
    return rows.map((o: any) => rowToProduct([
      o['ID'], o['Tên'], o['Giá (VND)'], o['Đơn vị'], o['Giá cũ (VND)'], o['Tồn kho'],
      o['Danh mục'], o['Xuất xứ'], o['Mùa'], o['Nhãn'], o['Emoji'], o['Ảnh 1 (URL)'], o['Ảnh 2 (URL)'], o['Ảnh 3 (URL)'], o['Mô tả'], o['Đánh giá'],
      o['Giá/quả (VND)'], o['Bán theo quả'],
    ])).filter((p): p is Product => !!p);
  }
  return rows.map(rowToProduct).filter((p): p is Product => !!p);
}

let cache: { at: number; products: Product[] } | null = null;

export function clearSheetProductsCache() {
  cache = null;
}

export type SheetProductResult = {
  ok: boolean;
  message: string;
  row?: number;
};

/** Thêm sản phẩm vào tab SanPham qua Apps Script action `addProduct`. */
export async function appendProductToSheet(product: Product): Promise<SheetProductResult> {
  const url = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (!url) return { ok: false, message: 'Chưa cấu hình Apps Script webhook để ghi Sheet.' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'addProduct', product }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || d.ok !== true) {
      return { ok: false, message: d.error || d.message || `Apps Script trả ${res.status}.` };
    }
    clearSheetProductsCache();
    return {
      ok: true,
      message: d.message || 'Đã thêm sản phẩm vào Google Sheet tab SanPham.',
      row: typeof d.row === 'number' ? d.row : undefined,
    };
  } catch (err) {
    return { ok: false, message: `Không ghi được Sheet: ${(err as Error).message}` };
  }
}


/** Cập nhật cột Q Giá/quả + cột R Bán theo quả cho sản phẩm đã có trong Sheet. */
export async function updateSheetFruitSetting(id: string, sellByFruit: boolean, pricePerFruit: number | null): Promise<SheetProductResult> {
  const url = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (!url) return { ok: false, message: 'Chưa cấu hình Apps Script webhook để ghi Sheet.' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'updateFruitSetting', id, sellByFruit, pricePerFruit }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || d.ok !== true) {
      return { ok: false, message: d.error || d.message || `Apps Script trả ${res.status}.` };
    }
    clearSheetProductsCache();
    return {
      ok: true,
      message: d.message || 'Đã cập nhật setting bán theo quả trong Google Sheet.',
      row: typeof d.row === 'number' ? d.row : undefined,
    };
  } catch (err) {
    return { ok: false, message: `Không ghi được Sheet: ${(err as Error).message}` };
  }
}

/**
 * Lấy mặt hàng từ tab SanPham. Trả null khi chưa cấu hình hoặc Sheet lỗi —
 * lúc đó /api/products tự fallback về data/products.json local.
 * Ưu tiên: GOOGLE_SHEET_ID (gviz, không cần Apps Script) → Webhook Apps Script.
 */
export async function getSheetProducts(): Promise<Product[] | null> {
  if (cache && Date.now() - cache.at < 60_000) return cache.products;
  try {
    let products: Product[] | null = null;
    if (process.env.GOOGLE_SHEET_ID) products = await fetchViaGviz(process.env.GOOGLE_SHEET_ID);
    if (!products?.length && process.env.GOOGLE_SHEET_WEBHOOK_URL) products = await fetchViaWebhook(process.env.GOOGLE_SHEET_WEBHOOK_URL);
    if (products?.length) cache = { at: Date.now(), products };
    return products?.length ? products : null;
  } catch {
    return null;
  }
}

export function productSource() {
  if (process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SHEET_WEBHOOK_URL) {
    return { mode: 'sheet' as const, tab: 'SanPham', label: 'Đang lấy mặt hàng từ Google Sheet — tab SanPham' };
  }
  return { mode: 'local' as const, tab: null, label: 'Chưa cấu hình Sheet — đang lấy mặt hàng từ data/products.json local' };
}

/* ------------------------------------------------------------------ */
/* Danh mục — tab DanhMuc (id, name), dùng cho select lọc + form      */
/* ------------------------------------------------------------------ */

export const DANHMUC_COLUMNS = ['id', 'name'];
export type Category = { id: string; name: string };

export function slugify(text: string) {
  return text.trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function fetchCategoriesViaGviz(sheetId: string): Promise<Category[] | null> {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=DanhMuc`;
  const res = await fetch(url, { next: { revalidate: 60 }, headers: { 'User-Agent': BROWSER_UA } });
  if (!res.ok) return null;
  const rows = parseCsv(await res.text()).slice(1); // bỏ hàng tiêu đề
  return rows
    .map(([id, name]) => ({ id: slugify(String(id || name || '')), name: String(name || '').trim() }))
    .filter((c) => c.name);
}

async function fetchCategoriesViaWebhook(webhook: string): Promise<Category[] | null> {
  const sep = webhook.includes('?') ? '&' : '?';
  const res = await fetch(`${webhook}${sep}action=categories`, { next: { revalidate: 60 } });
  if (!res.ok) return null;
  const data = await res.json();
  const rows: any[] = Array.isArray(data) ? data : data.categories || [];
  if (!rows.length) return null;
  if (typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
    return rows.map((o: any) => ({ id: String(o.id || slugify(o.name || '')), name: String(o.name || '') })).filter((c) => c.name);
  }
  return rows.map(([id, name]) => ({ id: String(id || slugify(String(name || ''))), name: String(name || '') })).filter((c) => c.name);
}

let catCache: { at: number; categories: Category[] } | null = null;

/** Lấy danh mục từ tab DanhMuc. Trả null khi chưa cấu hình/lỗi → API fallback local. */
export async function getSheetCategories(): Promise<Category[] | null> {
  if (catCache && Date.now() - catCache.at < 60_000) return catCache.categories;
  try {
    let cats: Category[] | null = null;
    if (process.env.GOOGLE_SHEET_ID) cats = await fetchCategoriesViaGviz(process.env.GOOGLE_SHEET_ID);
    if (!cats?.length && process.env.GOOGLE_SHEET_WEBHOOK_URL) cats = await fetchCategoriesViaWebhook(process.env.GOOGLE_SHEET_WEBHOOK_URL);
    if (cats?.length) catCache = { at: Date.now(), categories: cats };
    return cats?.length ? cats : null;
  } catch {
    return null;
  }
}
