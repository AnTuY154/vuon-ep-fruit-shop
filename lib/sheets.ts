import type { Order } from './types';

/**
 * Ghi đơn vào Google Sheet.
 * HIỆN TẠI (theo yêu cầu của Anh): mặc định THÀNH CÔNG (mock).
 * - Đơn luôn được lưu local vào data/orders.json (để /admin xem được ngay).
 * - Nếu Anh đã điền GOOGLE_SHEET_WEBHOOK_URL (Apps Script Web App, xem CHECKLIST.html
 *   bước 3) thì hàm này POST đơn sang đó để ghi vào Sheet thật.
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
    return { mode: 'sheets-api', status: 'success', message: 'Đã cấu hình Sheet ID — đang dùng chế độ chờ Sheets API (xem CHECKLIST bước 3b). Đơn đã lưu local.' };
  }
  return {
    mode: 'mock',
    status: 'success',
    message: 'Chưa cấu hình Google Sheet thật — đơn đã lưu local và sẽ ghi vào Sheet khi Anh điền Cài đặt (xem CHECKLIST.html bước 3).',
  };
}

export function sheetStatus() {
  if (process.env.GOOGLE_SHEET_WEBHOOK_URL) return { configured: true, mode: 'webhook', label: 'Đã nối Google Sheet thật (Apps Script Webhook)' };
  if (process.env.GOOGLE_SHEET_ID) return { configured: true, mode: 'sheets-api', label: 'Đã nhập Sheet ID — chờ hoàn thiện Sheets API' };
  return { configured: false, mode: 'mock', label: 'Chưa cấu hình — đang ở chế độ tạm (mock thành công), đơn lưu local' };
}
