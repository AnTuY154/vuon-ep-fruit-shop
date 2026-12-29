import type { Metadata } from 'next';
import { Playfair_Display, Be_Vietnam_Pro, Dancing_Script } from 'next/font/google';
import './globals.css';
import { SHOP_INFO } from '@/lib/shop-info';

// Sang trọng: serif Playfair cho tiêu đề. Gần gũi: Be Vietnam Pro — chữ Việt rõ, ấm, dễ đọc.
const display = Playfair_Display({ subsets: ['vietnamese', 'latin'], weight: ['500', '600', '700', '800'], style: ['normal', 'italic'], variable: '--font-display' });
const script = Dancing_Script({ subsets: ['vietnamese', 'latin'], weight: ['500', '600', '700'], variable: '--font-script' });
const body = Be_Vietnam_Pro({ subsets: ['vietnamese', 'latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-body' });

const SITE_URL = 'https://vuon-ep-fruit-shop-git-main-tuan4.vercel.app';
const SITE_NAME = 'Góc Quả';
const SITE_DESC =
  'Góc Quả — nhà vườn gia đình tại 61 Vân Hồ 3, Hai Bà Trưng, Hà Nội. Trái cây tươi mỗi ngày, mở cửa 6:00–20:00, đặt online và giao theo ngày bạn chọn.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Góc Quả — Trái cây tươi theo mùa', template: '%s | Góc Quả' },
  description: SITE_DESC,
  keywords: [
    'trái cây tươi',
    'hoa quả theo mùa',
    'xoài cát Hòa Lộc',
    'bưởi da xanh',
    'dâu tây Đà Lạt',
    'nhà vườn gia đình',
    'trái cây tươi mỗi ngày',
    'mua trái cây online',
    'giỏ quà trái cây',
    'Góc Quả',
  ],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: SITE_URL,
    siteName: SITE_NAME,
    title: 'Góc Quả — Trái cây tươi theo mùa',
    description: SITE_DESC,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Góc Quả — Trái cây tươi theo mùa' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Góc Quả — Trái cây tươi theo mùa',
    description: SITE_DESC,
    images: ['/og.png'],
  },
  robots: { index: true, follow: true },
  alternates: { canonical: SITE_URL },
  icons: { icon: '/logo.svg', apple: '/og.png' },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Góc Quả', statusBarStyle: 'default' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: SITE_NAME,
    url: SITE_URL,
    telephone: '+84398431529',
    address: {
      '@type': 'PostalAddress',
      streetAddress: '61 Vân Hồ 3',
      addressLocality: 'Hai Bà Trưng',
      addressRegion: 'Hà Nội',
      addressCountry: 'VN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: SHOP_INFO.latitude,
      longitude: SHOP_INFO.longitude,
    },
  };
  return (
    <html lang="vi">
      <body className={`${display.variable} ${body.variable} ${script.variable}`}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        {children}
      </body>
    </html>
  );
}
