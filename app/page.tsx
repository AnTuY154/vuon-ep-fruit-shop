import Shop from '@/components/ShopClient';
import { getProducts } from '@/lib/db';

// Server Component: lấy mặt hàng phía server để HTML trả về đã có tên
// sản phẩm (SEO / bot / curl thấy được), rồi đưa cho ShopClient tương tác.
export const dynamic = 'force-dynamic';

export default function Page() {
  return <Shop initialProducts={getProducts()} />;
}
