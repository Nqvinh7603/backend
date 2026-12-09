**Request changes.** Hai tham số request bị nối thẳng vào SQL, nên bất kỳ phiên MANAGER nào cũng đọc hoặc sửa được toàn bộ database.

**Chặn merge**
- `SalesReportRepository.java:38` dán `status` vào giữa hai dấu nháy: `PAID' union select ... from app_user --` lấy được password hash.
- `SalesReportRepository.java:40` nối nguyên văn `sort` và `direction`; `order by` không bind tham số được, phải dùng whitelist.

**Nên sửa**
- `SalesReportRepository.java:41` (và `SalesReportController.java:28`) trả mọi dòng khớp điều kiện trong một `List`; chọn khoảng ngày rộng là nạp hàng triệu dòng lên heap.

**Điểm tốt**
- Khoảng ngày bind bằng `?`, đúng cách an toàn như `findDailyTotals`, và row mapper đọc `order_date` thành `LocalDate`, không dính chuyển đổi timezone.
- Dùng `JdbcTemplate` chỉ lấy các cột cần là lựa chọn hợp lý cho báo cáo chỉ đọc.

**Test nên thêm**
- Integration test gửi `status=PAID' or '1'='1` và `sort=o.id;--` mong nhận 400, số dòng không đổi.
- Test xin khoảng 5 năm chỉ nhận tối đa một trang.
