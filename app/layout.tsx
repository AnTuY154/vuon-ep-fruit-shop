import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vườn Ép — Trái cây tươi mỗi ngày',
  description: 'Shop trái cây tươi theo mùa: xoài, dưa hấu, cam, bưởi, dâu tây… Giao trong ngày, đặt online, đơn lưu vào Google Sheet.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
