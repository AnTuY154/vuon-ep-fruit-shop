# Apps Script cho Góc Quả: trạng thái thanh toán + webhook SePay

Web đã gọi Apps Script webhook với 2 action:

- `{ action: 'updatePaymentStatus', id, paymentStatus }` khi admin đổi
  Chưa/Đã thanh toán trong `/admin`.
- `{ action: 'recordSePayPayment', paymentCode, transactionId, amount, paidAt }`
  khi webhook SePay đã xác thực HMAC và khớp tài khoản nhận tiền.

Apps Script là lớp bền vững của thanh toán: tìm đơn theo **Mã thanh toán**
(cột R), chống xử lý trùng theo **Mã giao dịch SePay** (cột T), kiểm tra số
tiền theo **Tổng tiền** (cột L), rồi mới ghi **Trạng thái TT** (cột N).

## 1. Thêm cột SePay vào tab DonHang

Giữ nguyên 17 cột A–Q hiện tại, thêm tiêu đề ở hàng 1:

| Cột | Tiêu đề |
|---|---|
| R | Mã thanh toán |
| S | Hạn thanh toán |
| T | Mã giao dịch SePay |
| U | Số tiền đã nhận |
| V | Thời gian thanh toán |

Trong đoạn Apps Script đang `appendRow([...])` cho đơn mới, thêm 5 giá trị
cuối mảng theo đúng thứ tự R–V:

```javascript
order.paymentCode || '',
order.paymentExpiresAt || '',
order.paymentTransactionId || '',
order.paidAmount || '',
order.paidAt || ''
```

Tên biến đơn có thể là `order`, `data.order` hoặc tên khác trong Mã.gs hiện
tại — dùng đúng tên biến đang có. Nếu đoạn ghi đơn dùng `getRange(...).setValues`
thay vì `appendRow`, mở rộng vùng ghi từ 17 lên 22 cột và thêm 5 giá trị trên.

## 2. Thêm 2 action vào doPost(e)

Dán đoạn dưới đây vào trong `doPost(e)`, sau khi đã parse JSON thành biến
`data` (đổi tên biến nếu Mã.gs hiện tại dùng tên khác), trước đoạn ghi đơn mới:

```javascript
if (data.action === 'updatePaymentStatus' || data.action === 'recordSePayPayment') {
  return handlePaymentAction_(data);
}
```

Sau đó dán 2 hàm này ở cuối file Mã.gs:

```javascript
function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function handlePaymentAction_(data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('DonHang');
    var values = sheet.getDataRange().getValues();

    // Cột (1-based): A=1 Mã đơn, L=12 Tổng tiền, N=14 Trạng thái TT,
    // R=18 Mã thanh toán, T=20 Mã giao dịch SePay,
    // U=21 Số tiền đã nhận, V=22 Thời gian thanh toán.
    if (data.action === 'updatePaymentStatus') {
      for (var i = 1; i < values.length; i++) {
        if (String(values[i][0]) === String(data.id)) {
          sheet.getRange(i + 1, 14).setValue(data.paymentStatus);
          return jsonOut_({ ok: true, updated: true, matched: true, orderId: String(data.id) });
        }
      }
      return jsonOut_({ ok: false, matched: false, error: 'Không tìm thấy mã đơn' });
    }

    // recordSePayPayment
    var paymentCode = String(data.paymentCode || '').toUpperCase();
    var transactionId = String(data.transactionId || '');
    var amount = Number(data.amount || 0);
    var paidAt = String(data.paidAt || new Date().toISOString());
    if (!paymentCode || !transactionId || !(amount > 0)) {
      return jsonOut_({ ok: false, matched: false, error: 'Thiếu mã thanh toán/giao dịch/số tiền' });
    }

    var targetRow = -1;
    for (var r = 1; r < values.length; r++) {
      var rowCode = String(values[r][17] || '').toUpperCase();
      var rowTx = String(values[r][19] || '');
      if (rowTx && rowTx === transactionId) {
        return jsonOut_({
          ok: true,
          matched: rowCode === paymentCode,
          duplicate: true,
          orderId: String(values[r][0] || ''),
          paymentStatus: String(values[r][13] || '')
        });
      }
      if (rowCode === paymentCode) targetRow = r;
    }

    if (targetRow < 0) {
      return jsonOut_({ ok: true, matched: false, duplicate: false });
    }

    var orderId = String(values[targetRow][0] || '');
    var total = Number(String(values[targetRow][11] || '').replace(/[^\d.-]/g, '')) || 0;
    var currentStatus = String(values[targetRow][13] || '');

    if (currentStatus === 'Đã thanh toán') {
      return jsonOut_({ ok: true, matched: true, duplicate: true, orderId: orderId, paymentStatus: currentStatus });
    }

    // Luôn ghi dấu vết giao dịch để admin đối soát, kể cả khi khách trả thiếu.
    sheet.getRange(targetRow + 1, 20).setValue(transactionId); // T
    sheet.getRange(targetRow + 1, 21).setValue(amount);        // U
    sheet.getRange(targetRow + 1, 22).setValue(paidAt);        // V

    if (amount < total) {
      return jsonOut_({
        ok: true, matched: true, duplicate: false, amountMismatch: true,
        orderId: orderId, paymentStatus: currentStatus
      });
    }

    sheet.getRange(targetRow + 1, 14).setValue('Đã thanh toán'); // N
    return jsonOut_({
      ok: true, matched: true, duplicate: false, amountMismatch: false,
      orderId: orderId, paymentStatus: 'Đã thanh toán'
    });
  } finally {
    lock.releaseLock();
  }
}
```

## 3. Triển khai lại Apps Script

**Triển khai → Quản lý bản triển khai → Sửa (bút chì) → Phiên bản: Mới →
Triển khai.** Giữ nguyên quyền truy cập “Bất kỳ ai” và URL `/exec` cũ;
không tạo bản triển khai mới kẻo đổi URL webhook đang cấu hình trên Vercel.

## 4. Kiểm chứng

1. Đặt 1 đơn test chọn **SePay QR** → tab `DonHang` phải có mã `DH...` ở cột R
   và hạn thanh toán ở cột S.
2. Chuyển khoản đúng số tiền, giữ nguyên nội dung `DH...`.
3. Cột N đổi thành **Đã thanh toán**, cột T/U/V có mã giao dịch, số tiền và
   thời gian nhận.
4. Gửi lại cùng webhook trong nhật ký SePay → hệ thống báo trùng, không ghi
   đè giao dịch cũ.
5. Xóa dòng đơn test sau khi kiểm chứng xong.
