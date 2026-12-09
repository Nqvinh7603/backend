**Request changes.** Báo cáo này lộ dữ liệu giữa các tenant theo ba đường độc lập; riêng mỗi đường đã là một sự cố bảo mật phải báo cáo.

**Chặn merge**
- `ReportController.java:33`: tenant đọc từ `X-Tenant-Id`, ai cũng tự đặt được. Dùng `user.tenantId()` từ principal như `/invoices` đang làm.
- `InvoiceRepository.java:38` (gọi ở `ReportService.java:40`): query native top khách hàng không lọc `tenant_id`, mọi tenant thấy top 10 của cả nền tảng.
- `ReportService.java:32`: cache key chỉ có tháng; tenant đầu tiên mở một tháng đã chốt sẽ điền entry cho tất cả. Thêm tenant vào key.

**Điểm tốt**
- Khoảng ngày nửa mở (`>= from and < to`) theo múi giờ báo cáo, không hoá đơn nào bị tính vào hai tháng.
- Chỉ cache tháng đã chốt là quy tắc hợp lý cho dữ liệu không còn đổi.

**Test nên thêm**
- Integration test với hai tenant có cùng tháng: gọi `/revenue` bằng người dùng của tenant A (có và không có `X-Tenant-Id` giả) và kiểm tra không có id hay số tiền nào của tenant B, cả trước và sau khi cache đã có dữ liệu.
- Test repository chạy mọi query với hai tenant đã seed, để query mới thiếu điều kiện lọc sẽ fail.
