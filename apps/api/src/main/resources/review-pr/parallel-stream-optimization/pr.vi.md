Export hoá đơn hằng tháng mất 3 đến 4 phút, phần lớn là chờ service tỷ giá (khoảng 40 ms mỗi hoá đơn). PR này làm nó nhanh gấp nhiều lần mà không phải sửa FX client, và mở export thành file CSV để team kế toán tải về.

**Thay đổi**
- `exportMonth`: tạo các dòng bằng `parallelStream()`, các lần tra tỷ giá chạy chồng lên nhau thay vì lần lượt; list kết quả cấp sẵn kích thước để khỏi phải resize.
- `SimpleDateFormat` giờ là hằng `static final` thay vì tạo mới cho mỗi dòng.
- `GET /api/exports/invoices?month=2026-11` (`ROLE_ACCOUNTANT`): CSV có header, mỗi hoá đơn một dòng và một dòng tổng VND.
- `ExportRow.toCsvLine()`.

**Kiểm thử**
- Export 300 hoá đơn test: trước 13 giây, sau 3,5 giây trên laptop 8 core.
- Mở CSV bằng Excel: các cột và dòng tổng đều đúng.
