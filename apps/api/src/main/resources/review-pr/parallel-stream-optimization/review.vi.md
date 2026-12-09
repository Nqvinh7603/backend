**Request changes.** Trên laptop đúng là nhanh hơn, nhưng export giờ có thể lặng lẽ mất dòng và in sai ngày, với file kế toán còn tệ hơn chậm.

**Chặn merge**
- `InvoiceExportService.java:45-47`: `forEach` của parallel stream add vào `ArrayList` thường; `add` đồng thời làm mất dòng, phá thứ tự số hoá đơn. Dùng `map(this::toRow).toList()`.
- `InvoiceExportService.java:22` và `:55`: một `SimpleDateFormat` dùng chung cho các thread; `Calendar` bên trong bị ghi đè, hoá đơn in ngày của hoá đơn khác. Dùng `DateTimeFormatter`.

**Nên sửa**
- `InvoiceExportService.java:46`: lệnh gọi HTTP blocking chạy trên common pool của cả JVM; pod 2 vCPU chỉ được khoảng 2 lệnh gọi cùng lúc và bỏ đói mọi thứ khác dùng pool. Dùng executor riêng, lấy tỷ giá một lần cho mỗi cặp tiền tệ và ngày.

**Điểm tốt**
- `ExportRow.toCsvLine()` ghi rõ vì sao không cần escape CSV, và đúng là các trường không chứa dấu phẩy.
- Endpoint CSV kiểm tra role và đặt tên file qua `Content-Disposition`.

**Test nên thêm**
- Export 5.000 hoá đơn với FX client stub, kiểm tra số dòng, thứ tự và ngày của từng dòng so với hoá đơn gốc.
- Chạy kiểm tra đó 20 lần trong vòng lặp, vì race chỉ thỉnh thoảng mới lộ.
