Thêm báo cáo doanh thu theo tháng cho dashboard kế toán: tổng doanh thu, số hoá đơn và 10 khách hàng lớn nhất trong tháng.

**Thay đổi**
- `GET /api/reports/revenue?month=2026-11`, chỉ cho `ROLE_FINANCE`. Tenant lấy từ `X-Tenant-Id` mà web app vốn đã gửi; tháng tương lai trả 400.
- `ReportService.revenueSummary`: tháng đã chốt được cache trong Redis (`revenue-summary`) vì hoá đơn không còn đổi; tháng hiện tại luôn tính trực tiếp.
- `InvoiceRepository`: query tổng hợp cho tổng tiền và số hoá đơn; query top khách hàng viết native để Postgres dùng index `(issued_at, customer_id)` và dừng ở `LIMIT`.

**Kiểm thử**
- Seed 400 nghìn hoá đơn: lần gọi đầu 180 ms, các lần sau từ cache dưới 5 ms.
- Unit test cho ranh giới tháng theo `Asia/Ho_Chi_Minh` và kiểm tra tháng tương lai.
