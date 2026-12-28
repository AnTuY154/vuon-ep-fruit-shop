export type Product = {
  id: string;
  name: string;
  price: number; // VND / 1 đơn vị (kg, hộp, quả...)
  unit: string; // "kg" | "hộp 500g" | "quả" ...
  /** Bán theo quả hay không. Tách riêng khỏi giá/quả. */
  sellByFruit?: boolean;
  /** Giá cố định theo quả (VND/quả). Có giá = không tách đơn; bán theo quả mà chưa có giá = shop cân/xác nhận. */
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
  /** Phần mua theo đơn vị gốc (kg/hộp), giá đã chốt. */
  regularSubtotal?: number;
  /** Phần mua theo quả chưa có giá cố định; shop cân và xác nhận lại trước khi giao/thanh toán phần này. */
  fruitEstimatedTotal?: number;
  requiresWeightConfirmation?: boolean;
  shippingFee: number;
  /** Khoảng cách giao hàng ước tính từ shop (km), tính phía server theo địa chỉ. */
  shippingDistanceKm?: number;
  /** Địa chỉ bản đồ khớp được khi tính ship, để shop đối chiếu. */
  shippingMatchedAddress?: string;
  total: number;
  paymentMethod: 'COD' | 'Chuyển khoản' | 'SePay QR';
  paymentStatus: 'Chưa thanh toán' | 'Đã thanh toán';
  /** Mã nội dung chuyển khoản SePay, VD DH0123456789. Chỉ có với đơn SePay QR. */
  paymentCode?: string;
  /** Hạn khách nên thanh toán QR (ISO). Tiền về sau hạn vẫn được ghi nhận để shop xử lý. */
  paymentExpiresAt?: string;
  /** ID giao dịch SePay đã khớp với đơn (chống xử lý webhook trùng). */
  paymentTransactionId?: string;
  /** Số tiền thực nhận từ webhook SePay. */
  paidAmount?: number;
  /** Thời gian webhook xác nhận đã nhận tiền (ISO). */
  paidAt?: string;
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
  // Cột R–V phục vụ SePay: mã nội dung chuyển khoản + dấu vết giao dịch để chống trùng.
  'Mã thanh toán', 'Hạn thanh toán', 'Mã giao dịch SePay', 'Số tiền đã nhận', 'Thời gian thanh toán',
];

export function formatVND(n: number) {
  return n.toLocaleString('vi-VN') + 'đ';
}
