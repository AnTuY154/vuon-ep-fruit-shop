# Apps Script — thêm sản phẩm từ Admin vào tab SanPham

Màn Admin “Thêm sản phẩm” tải ảnh lên Cloudinary trước, sau đó web gửi
`POST { action: "addProduct", product: {...} }` tới Apps Script webhook hiện tại.
Apps Script cần thêm action `addProduct` để ghi một dòng mới vào tab `SanPham`
đủ 17 cột A–Q.

## 1. Thêm nhánh xử lý trong `doPost`

Trong `doPost`, trước nhánh ghi đơn mặc định, thêm:

```javascript
if (data.action === 'addProduct') {
  return ContentService
    .createTextOutput(JSON.stringify(addProduct_(data.product || {})))
    .setMimeType(ContentService.MimeType.JSON);
}
```

Nếu file hiện tại đã có helper trả JSON riêng thì dùng helper đó thay cho
`ContentService...`, miễn response JSON có dạng
`{ ok: true, row: <số dòng>, message: "..." }` khi thành công và
`{ ok: false, error: "..." }` khi thất bại.

## 2. Thêm hàm `addProduct_`

```javascript
function addProduct_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('SanPham');
    if (!sheet) return { ok: false, error: 'Không tìm thấy tab SanPham.' };

    var id = String(p.id || '').trim();
    var name = String(p.name || '').trim();
    var price = Number(p.price || 0);
    if (!id || !name || !(price > 0)) {
      return { ok: false, error: 'Thiếu ID, tên hoặc giá sản phẩm.' };
    }

    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (String(ids[i][0] || '').trim() === id) {
          return { ok: false, error: 'ID sản phẩm đã tồn tại: ' + id };
        }
      }
    }

    var images = Array.isArray(p.images) ? p.images : (p.image ? [p.image] : []);
    sheet.appendRow([
      id,
      name,
      price,
      String(p.unit || 'kg'),
      p.oldPrice ? Number(p.oldPrice) : '',
      Number(p.stock || 0),
      String(p.category || ''),
      String(p.origin || ''),
      String(p.season || 'Quanh năm'),
      String(p.tag || ''),
      String(p.emoji || '🍎'),
      String(images[0] || ''),
      String(images[1] || ''),
      String(images[2] || ''),
      String(p.desc || ''),
      p.rating === undefined || p.rating === null ? 5 : Number(p.rating),
      p.pricePerFruit ? Number(p.pricePerFruit) : ''
    ]);

    var row = sheet.getLastRow();
    return {
      ok: true,
      row: row,
      message: 'Đã thêm sản phẩm vào Google Sheet tab SanPham (dòng ' + row + ').'
    };
  } catch (err) {
    return { ok: false, error: 'Không ghi được SanPham: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}
```

## 3. Deploy

- Giữ nguyên Web App deployment hiện tại, Execute as **Me**, quyền **Anyone**.
- Tạo phiên bản mới của deployment cũ để giữ nguyên URL `/exec`.
- Không tạo deployment URL mới, vì Vercel đang dùng webhook URL cũ.
