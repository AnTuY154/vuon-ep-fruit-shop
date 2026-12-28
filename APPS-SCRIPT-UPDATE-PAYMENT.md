# Đồng bộ trạng thái thanh toán xuống Sheet (action `updatePaymentStatus`)

Web đã gọi sẵn webhook với `{ action: 'updatePaymentStatus', id, paymentStatus }`
khi Anh đổi "Chưa/Đã thanh toán" trong `/admin` (xem `lib/sheets.ts`).
Chỉ còn thiếu phía Apps Script (Mã.gs) nhận action này và ghi vào cột
**N (Trạng thái TT)** của tab `DonHang` — cột O là Trạng thái đơn, đã có
action `updateStatus` lo.

## Cách gắn (làm 1 lần, khoảng 2 phút)

1. Mở Google Sheet của shop → **Tiện ích mở rộng → Apps Script**.
2. Trong hàm `doPost(e)` hiện có, ngay sau đoạn xử lý `updateStatus`,
   thêm đoạn dưới đây (điều chỉnh tên biến `data`/`body` cho khớp code
   hiện tại của Anh nếu khác):

```javascript
if (data.action === 'updatePaymentStatus') {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('DonHang');
  var ids = sheet.getRange('A:A').getValues();
  for (var i = 1; i < ids.length; i++) {
    if (String(ids[i][0]) === String(data.id)) {
      sheet.getRange(i + 1, 14).setValue(data.paymentStatus); // cột N = Trạng thái TT
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, updated: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }
  return ContentService
    .createTextOutput(JSON.stringify({ ok: false, error: 'Không tìm thấy mã đơn' }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

3. **Triển khai → Quản lý bản triển khai → Sửa (bút chì) → Phiên bản: Mới
   → Triển khai.** Giữ nguyên quyền truy cập "Bất kỳ ai" và URL `/exec`
   cũ (không tạo bản triển khai mới, kẻo đổi URL webhook).

## Kiểm chứng

Đặt 1 đơn test trên shop → vào `/admin` đổi trạng thái thanh toán sang
"Đã thanh toán" → mở tab `DonHang`, cột N của đơn đó phải đổi theo.
Xong thì xóa dòng đơn test.
