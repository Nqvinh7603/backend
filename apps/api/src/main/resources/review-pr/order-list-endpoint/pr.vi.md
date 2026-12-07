Thêm endpoint `GET /api/orders` để trang quản trị hiện danh sách đơn hàng, mới nhất trước.

**Thay đổi**
- `OrderSummaryResponse`: DTO gọn cho một dòng danh sách (mã đơn, tên khách, số món, tổng tiền, trạng thái, ngày tạo).
- `OrderService.listOrders()`: đọc đơn trong transaction chỉ đọc, sắp theo `createdAt` giảm dần.
- `OrderController`: thêm route danh sách cạnh route chi tiết. Mọi route `/api/**` của trang quản trị đã được `SecurityConfig` giới hạn cho ADMIN.

**Kiểm thử**
- Chạy local với 20 đơn mẫu: trả đúng thứ tự, đúng số món.
