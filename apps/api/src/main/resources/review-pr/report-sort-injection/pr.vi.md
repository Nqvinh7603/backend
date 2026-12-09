Thêm báo cáo chi tiết đơn hàng cho quản lý cửa hàng: lọc theo khoảng ngày và trạng thái, sắp xếp theo cột bất kỳ.

**Thay đổi**
- `SalesReportRepository.findSales`: dựng câu SQL động bằng `StringBuilder`; khoảng ngày truyền bằng tham số `?`, điều kiện trạng thái chỉ thêm khi có.
- `SalesReportController`: endpoint `GET /api/reports/sales?from=&to=&status=&sort=&direction=`, mặc định mới nhất trước. Route `/api/reports/**` đã giới hạn cho role MANAGER.
- Dùng `JdbcTemplate` như báo cáo theo ngày để giữ nhẹ, không nạp entity.

**Kiểm thử**
- Lọc `status=PAID` trong tháng 11: khớp số đơn trên trang quản trị.
- `sort=c.full_name&direction=asc` trả đúng thứ tự tên khách.
