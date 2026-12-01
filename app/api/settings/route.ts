import { NextResponse } from 'next/server';
import { sheetStatus } from '@/lib/sheets';
import { SHEET_COLUMNS } from '@/lib/types';

/** Trạng thái cấu hình Sheet — trang /admin > Cài đặt đọc từ đây. Anh sẽ điền setting sau. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    sheet: sheetStatus(),
    sheetTab: process.env.GOOGLE_SHEET_TAB || 'DonHang',
    columns: SHEET_COLUMNS,
    adminLogin: 'Mật khẩu mặc định vuonep123 — đổi trong .env.local (ADMIN_PASSWORD)',
  });
}
