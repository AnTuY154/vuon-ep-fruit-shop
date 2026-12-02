import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] }],
    sitemap: 'https://vuon-ep-fruit-shop-git-main-tuan4.vercel.app/sitemap.xml',
  };
}
