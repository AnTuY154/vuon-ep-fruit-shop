import type { Metadata } from 'next';
import { Playfair_Display, Be_Vietnam_Pro } from 'next/font/google';
import './globals.css';

// Sang trọng: serif Playfair cho tiêu đề. Gần gũi: Be Vietnam Pro — chữ Việt rõ, ấm, dễ đọc.
const display = Playfair_Display({ subsets: ['vietnamese', 'latin'], weight: ['500', '600', '700'], variable: '--font-display' });
const body = Be_Vietnam_Pro({ subsets: ['vietnamese', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'Vườn Ép — Trái cây tươi mỗi ngày',
  description: 'Shop trái cây tươi theo mùa: xoài, dưa hấu, cam, bưởi, dâu tây… Giao trong ngày, đặt online, đơn lưu vào Google Sheet.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className={`${display.variable} ${body.variable}`}>{children}</body>
    </html>
  );
}
