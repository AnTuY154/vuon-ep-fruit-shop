# Góc Quả — Website bán hoa quả + Admin

Chung **1 repo, 1 source Next.js (App Router)** cho cả 2 website:

| Trang | Đường dẫn | Làm gì |
|---|---|---|
| Shop bán hoa quả | `/` | Xem mặt hàng → thêm vào giỏ → thanh toán → đơn lưu vào Google Sheet |
| Admin quản lý | `/admin` | Xem đơn, đổi trạng thái, thêm/sửa/xóa mặt hàng, xem trạng thái Sheet |

## Chạy thử (2 phút)

```bash
npm install
cp .env.example .env.local   # chưa cần điền gì — API Sheet đang ở chế độ mock thành công
npm run dev                  # mở http://localhost:3000
```

- Shop: http://localhost:3000
- Admin: http://localhost:3000/admin — mật khẩu mặc định `(đặt bằng ADMIN_PASSWORD phía server)`

## Đơn hàng → Google Sheet

- API: `POST /api/orders` — validate tên, SĐT (10 số), địa chỉ, ngày giao, giỏ hàng → lưu `data/orders.json` → gọi `lib/sheets.ts` để ghi Sheet. Đổi trạng thái đơn: `PATCH /api/orders/:id` (hoặc `PATCH /api/orders` với `{id, status}` trong body).
- Đơn hàng: `POST /api/orders` lưu local + ghi Sheet thật khi có `GOOGLE_SHEET_WEBHOOK_URL` (Apps Script) trong `.env.local`.
- **Mặt hàng từ Sheet tab `SanPham`**: `GET /api/products` ưu tiên đọc tab `SanPham` (14 cột: ID, Tên, Giá, Đơn vị, Giá cũ, Tồn kho, Danh mục, Xuất xứ, Mùa, Nhãn, Emoji, Ảnh, Mô tả, Đánh giá) qua gviz khi có `GOOGLE_SHEET_ID` (Sheet chia sẻ "ai có link đều xem được"), hoặc qua Apps Script `GET ?action=products`. Chưa cấu hình → fallback `data/products.json` local. File mẫu import: `SanPham-mau.csv` ở gốc repo. Khi nguồn là Sheet, trang Admin chỉ xem danh sách (sửa giá/tồn kho trực tiếp trong Sheet).
- Cột Sheet DonHang (22 cột: 17 cột đơn hàng + 5 cột SePay R–V, đúng thứ tự) — xem `lib/types.ts` → `SHEET_COLUMNS`.

## Thanh toán SePay QR (gói Free, 1 webhook)

- Đơn chọn **SePay QR** được sinh mã nội dung `DH` + 10 chữ số, QR động đúng
  số tiền và màn hình chờ thanh toán tự kiểm tra trạng thái mỗi 5 giây.
- Webhook nhận tại `POST /api/sepay/webhook`, xác thực HMAC-SHA256 trên raw
  body, kiểm tra tài khoản/VA + mã thanh toán + số tiền, chống trùng theo
  transaction ID. Thiếu tiền không tự đánh dấu đã thanh toán.
- Biến môi trường trên Vercel: `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`,
  `SEPAY_ACCOUNT_HOLDER`, `SEPAY_WEBHOOK_SECRET`, `SEPAY_PAYMENT_PREFIX=DH`,
  `SEPAY_PAYMENT_TTL_MINUTES=30`. Không commit secret thật.
- Apps Script cần action `updatePaymentStatus` + `recordSePayPayment` và cột
  R–V trong tab DonHang — xem `APPS-SCRIPT-UPDATE-PAYMENT.md`.

## File hướng dẫn cho Anh

Mở **`CHECKLIST.html`** bằng trình duyệt (double-click) — có checklist tick được, in ra được:
1. Tạo repo GitHub, 2. Deploy Vercel, 3. Test 1 đơn thật, 4. Đổi mật khẩu admin, 5. Việc Anh cần gửi (giá thật, ảnh thật, phí ship…).

## Cấu trúc

```
app/page.tsx            Shop (giỏ hàng + checkout + đặt hàng)
app/admin/page.tsx      Admin (đơn hàng / mặt hàng / cài đặt Sheet)
app/api/products/       CRUD mặt hàng (data/products.json)
app/api/orders/         Tạo đơn, xem đơn, đổi trạng thái + ghi Sheet
app/api/settings/       Trạng thái cấu hình Sheet
lib/sheets.ts           Ghi Sheet: webhook → Sheets API → mock
lib/db.ts               Đọc/ghi JSON local (products, orders)
data/products.json      12 mặt hàng mẫu (xoài, dưa hấu, cam, bưởi…)
CHECKLIST.html          Checklist + hướng dẫn cho chủ shop
```

## Ảnh sản phẩm — Cloudinary (miễn phí)

Mỗi sản phẩm có tối đa 3 ảnh (ảnh 1 là ảnh bìa). Admin tải ảnh lên trực tiếp qua
Cloudinary gói Free (25 credits/tháng, không cần thẻ) hoặc dán link ảnh tay.

1. Tạo tài khoản free tại https://cloudinary.com, vào **Settings → Upload → Add upload preset**,
   chọn **Signing mode: Unsigned**, lưu lại tên preset.
2. Điền vào `.env.local` (local) và vào Vercel → Settings → Environment Variables (deploy):
   `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=<tên cloud>` và
   `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET=<tên preset>`.
3. Không cần API secret — upload unsigned không dùng secret, đừng dán secret vào đâu cả.

Tab SanPham trong Sheet có 3 cột ảnh: `Ảnh 1 (URL)`, `Ảnh 2 (URL)`, `Ảnh 3 (URL)`.
