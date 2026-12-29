import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin',
  manifest: '/admin-manifest.webmanifest',
  appleWebApp: { capable: true, title: 'GQ Admin', statusBarStyle: 'default' },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
