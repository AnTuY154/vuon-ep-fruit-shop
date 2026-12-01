import { NextResponse } from 'next/server';
import { productSource, sheetStatus } from '@/lib/sheets';
import { SANPHAM_COLUMNS } from '@/lib/sheets';
import { SHEET_COLUMNS } from '@/lib/types';
import { cloudinaryConfig } from '@/lib/cloudinary';

/** Trạng thái cấu hình Sheet — trang /admin > Cài đặt đọc từ đây. Anh sẽ điền setting sau. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    sheet: sheetStatus(),
    products: productSource(),
    sanPhamColumns: SANPHAM_COLUMNS,
    sheetTab: process.env.GOOGLE_SHEET_TAB || 'DonHang',
    columns: SHEET_COLUMNS,
    adminLogin: 'Mật khẩu mặc định vuonep123 — đổi trong .env.local (ADMIN_PASSWORD)',
    cloudinary: (() => { const c = cloudinaryConfig(); return { ...c, label: c.configured ? `Đã nối Cloudinary (cloud ${c.cloudName}, preset ${c.uploadPreset}) — Admin tải ảnh lên được` : 'Chưa cấu hình Cloudinary — Admin chỉ nhập link ảnh tay (điền NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME + NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET)' }; })(),
  });
}
