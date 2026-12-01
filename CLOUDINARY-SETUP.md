# Cấu hình Cloudinary cho Vườn Ép — Hướng dẫn từng bước

Shop dùng Cloudinary gói **Free** để lưu ảnh sản phẩm (mỗi sản phẩm tối đa 3 ảnh).
Gói Free: 25 credits/tháng, **không cần thẻ tín dụng**, đủ cho ~120 ảnh và khoảng
25.000 lượt xem trang/tháng. Anh chỉ cần làm 3 bước dưới đây (khoảng 5 phút),
phần điền cấu hình vào web mình sẽ làm.

> ⚠️ **Chỉ gửi 2 thứ**: Cloud Name và tên Upload Preset. **Không gửi API Key,
> API Secret hay mật khẩu Cloudinary** — shop không cần chúng.

---

## Bước 1 — Tạo tài khoản miễn phí

1. Mở https://cloudinary.com/users/register/free
2. Đăng ký bằng email, hoặc bấm **Sign up with Google / GitHub** cho nhanh.
3. Điền tên + chọn mục đích (chọn bừa cũng được, ví dụ "E-commerce"), bấm **Create Account**.
4. Vào email xác nhận tài khoản nếu Cloudinary yêu cầu.

## Bước 2 — Lấy Cloud Name

1. Đăng nhập xong sẽ vào **Dashboard** (https://console.cloudinary.com/console).
2. Ở đầu trang Dashboard có dòng **Cloud name** — ví dụ `dxxxxxxxx`.
   (Hoặc vào **Settings** ⚙️ góc trái dưới → tab **Account** → mục **Cloud name**.)
3. Ghi lại giá trị này.

## Bước 3 — Tạo Upload Preset (kiểu Unsigned)

Preset là "giấy phép tải lên" để trang Admin up ảnh thẳng lên Cloudinary
mà không cần mật khẩu. **Bắt buộc chọn Unsigned**, chọn Signed sẽ lỗi.

1. Trong Console Cloudinary, bấm **Settings** ⚙️ (góc trái dưới).
2. Chọn tab **Upload** ở trên cùng.
3. Kéo xuống mục **Upload presets** → bấm **Add upload preset**.
4. Điền như sau:
   - **Preset name**: đặt tên dễ nhớ, ví dụ `vuon-ep` (hoặc để tên tự sinh cũng được).
   - **Signing mode**: chọn **Unsigned** ← quan trọng nhất.
   - **Folder**: để trống cũng được (code đã tự lưu ảnh vào thư mục `vuon-ep`).
   - Các mục còn lại giữ mặc định.
5. Bấm **Save**.
6. Ghi lại **Preset name** vừa tạo.

## Bước 4 — Gửi mình 2 giá trị

Nhắn cho mình đúng 2 dòng:

```
Cloud name: <giá trị ở Bước 2>
Upload preset: <tên preset ở Bước 3>
```

Mình sẽ điền vào cấu hình web:

```
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=<cloud name>
NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET=<tên preset>
```

- Chạy local: điền vào file `.env.local` trong repo rồi chạy lại `npm run dev`.
- Deploy Vercel: vào **Vercel → Project → Settings → Environment Variables**,
  thêm 2 biến trên rồi **Redeploy**.

## Bước 5 — Kiểm tra

1. Mở trang **/admin** → đăng nhập → tab **Mặt hàng** → bấm **Sửa** 1 món.
2. Mục **Ảnh sản phẩm** phải hiện dòng: `☁️ Đã nối Cloudinary (<cloud name>)`.
3. Bấm **📤 Tải lên** ở ô ảnh 1 → chọn 1 ảnh trên máy → ảnh hiện lên ô xem trước.
4. Bấm **💾 Lưu mặt hàng**, ra shop bấm vào món đó phải thấy ảnh vừa up.

---

## Xử lý lỗi thường gặp

| Hiện tượng | Cách sửa |
|---|---|
| Admin chỉ hiện "Chưa cấu hình Cloudinary" | Chưa điền đủ 2 biến env, hoặc điền xong chưa chạy lại / redeploy. |
| Bấm Tải lên báo `Upload preset not found` | Sai tên preset — kiểm tra lại tên ở Settings → Upload → Upload presets. |
| Bấm Tải lên báo `Signed upload` / `Invalid signature` | Preset đang ở chế độ **Signed**. Sửa lại thành **Unsigned** rồi lưu. |
| Ảnh up lên nhưng shop không thấy | Ảnh chưa lưu (quên bấm **Lưu mặt hàng**), hoặc đang xem bản web cũ chưa redeploy. |
| Hết dung lượng Free | Vào Dashboard xem mục **Usage**. 120 ảnh chỉ tốn ~0,1GB nên gần như không bao giờ hết vì lưu trữ — chủ yếu tốn băng thông khi nhiều người xem. |

## Ghi chú

- Ảnh up lên tự động được nén + resize khi hiển thị (tối đa 800px), nên ảnh gốc
  chụp bằng điện thoại vẫn nhẹ khi khách xem.
- Giới hạn file ảnh trên gói Free: tối đa **10MB/ảnh**.
- Muốn đổi tên preset sau này: tạo preset mới rồi báo mình tên mới là xong,
  ảnh cũ vẫn còn nguyên trên Cloudinary.
