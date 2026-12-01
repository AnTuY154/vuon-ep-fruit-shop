# 🍊 Vườn Ép — Website bán hoa quả + Admin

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
- Admin: http://localhost:3000/admin — mật khẩu mặc định `vuonep123`

## Đơn hàng → Google Sheet

- API: `POST /api/orders` — validate tên, SĐT (10 số), địa chỉ, ngày giao, giỏ hàng → lưu `data/orders.json` → gọi `lib/sheets.ts` để ghi Sheet. Đổi trạng thái đơn: `PATCH /api/orders/:id` (hoặc `PATCH /api/orders` với `{id, status}` trong body).
- **Hiện tại mặc định thành công (mock)** theo yêu cầu của Anh — Anh sẽ tạo phần Cài đặt sau. Khi đó chỉ cần điền `GOOGLE_SHEET_WEBHOOK_URL` (Apps Script) hoặc `GOOGLE_SHEET_ID` + Service Account vào `.env.local`, không đổi API.
- Cột Sheet (17 cột, đúng thứ tự) — xem `lib/types.ts` → `SHEET_COLUMNS` và **CHECKLIST.html bước 2**.

## File hướng dẫn cho Anh

Mở **`CHECKLIST.html`** bằng trình duyệt (double-click) — có checklist tick được, in ra được:
1. Tạo repo GitHub, 2. Tạo Google Sheet đúng 17 cột, 3. Nối Sheet thật (Apps Script, làm sau cũng được), 4. Deploy Vercel, 5. Test 1 đơn thật, 6. Đổi mật khẩu admin, 7. Việc Anh cần gửi (giá thật, ảnh thật, phí ship…).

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
