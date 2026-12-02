import type { Metadata } from 'next';

// Trang quản trị không cho công cụ tìm kiếm index.
export const metadata: Metadata = {
  title: 'Admin — Góc Quả',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
