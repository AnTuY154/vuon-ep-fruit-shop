export type Product = {
  id: string;
  name: string;
  price: number; // VND / 1 đơn vị (kg, hộp, quả...)
  unit: string; // "kg" | "hộp 500g" | "quả" ...
  /** Giá bán theo quả (VND/quả). Không có = mặt hàng này không bán theo quả. */
  pricePerFruit?: number;
  oldPrice?: number;
  stock: number;
  category: string; // "Trái cây theo mùa" | "Nhập khẩu" | "Combo / Giỏ quà"
  origin: string;
  season: string; // Xuân | Hạ | Thu | Đông | Quanh năm
  tag?: string; // "Bán chạy" | "Mới" | "Giảm giá" ...
  /** Emoji chỉ còn lưu trong dữ liệu (Admin vẫn hiện) — shop không hiện emoji nữa, card chỉ hiện ảnh. */
  emoji: string;
  image: string; // Ảnh bìa (ảnh đầu tiên), có fallback emoji nếu ảnh lỗi
  images?: string[]; // Tối đa 3 ảnh/sản phẩm — Ảnh 1 là ảnh bìa
  desc: string;
  rating: number;
};

export type CartItem = { id: string; qty: number; unit: string };

export type OrderItem = {
  productId: string;
  name: string;
  qty: number;
  unit: string;
  price: number;
  total: number;
};

export type Order = {
  id: string; // VD: VE-20261201-0001
  createdAt: string; // ISO — Ngày nhận đơn
  deliveryDate: string; // Ngày giao mong muốn
  customerName: string;
  phone: string;
  address: string;
  items: OrderItem[];
  totalQty: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  paymentMethod: 'COD' | 'Chuyển khoản' | 'SePay QR';
  paymentStatus: 'Chưa thanh toán' | 'Đã thanh toán';
  status: 'Mới' | 'Đang chuẩn bị' | 'Đang giao' | 'Hoàn thành' | 'Đã hủy';
  note: string;
  source: 'Web' | 'Admin';
};

/** Thứ tự cột trong Google Sheet — xem CHECKLIST.html bước 2. Một dòng = 1 đơn. */
export const SHEET_COLUMNS = [
  'Mã đơn', 'Ngày nhận đơn', 'Giờ nhận', 'Tên khách', 'SĐT', 'Địa chỉ giao',
  'Ngày giao mong muốn', 'Mặt hàng (tên + SL)', 'Tổng số lượng', 'Đơn giá',
  'Thành tiền từng món', 'Tổng tiền', 'Phương thức TT', 'Trạng thái TT',
  'Trạng thái đơn', 'Ghi chú', 'Nguồn',
];

export function formatVND(n: number) {
  return n.toLocaleString('vi-VN') + 'đ';
}
