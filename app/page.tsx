import Shop from '@/components/ShopClient';
import { getProducts } from '@/lib/db';
import { getSheetProducts } from '@/lib/sheets';

// Server Component: lấy mặt hàng phía server để HTML trả về đã có tên
// sản phẩm (SEO / bot / curl thấy được), rồi đưa cho ShopClient tương tác.
// Ưu tiên mặt hàng thật từ Google Sheet (giống /api/products), fallback local.
export const dynamic = 'force-dynamic';

const SITE_URL = 'https://vuon-ep-fruit-shop-git-main-tuan4.vercel.app';

export default async function Page() {
  const products = (await getSheetProducts()) ?? getProducts();
  const items = products.filter((p) => p.price > 0);
  // Dữ liệu có cấu trúc: cửa hàng + danh sách mặt hàng thật (giá/tồn kho thật).
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'GroceryStore',
        name: 'Góc Quả',
        description: 'Shop trái cây tươi theo mùa với 30 năm kinh nghiệm — mâm cúng, giỏ quà cho những dịp quan trọng. Chọn kỹ từng quả, giao trong ngày.',
        url: SITE_URL,
      },
      {
        '@type': 'ItemList',
        name: 'Trái cây tươi theo mùa',
        itemListElement: items.map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'Product',
            name: p.name,
            description: p.desc || undefined,
            image: p.image || undefined,
            offers: {
              '@type': 'Offer',
              price: p.price,
              priceCurrency: 'VND',
              availability:
                p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            },
          },
        })),
      },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Shop initialProducts={products} />
    </>
  );
}
