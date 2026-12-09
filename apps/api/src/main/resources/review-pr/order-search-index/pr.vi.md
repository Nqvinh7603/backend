Thêm trang tìm đơn hàng cho merchant: lọc theo trạng thái, tìm theo email khách, mới nhất lên đầu, có phân trang và tổng số đơn để hiện "Trang 3 / 120".

**Thay đổi**
- `GET /api/merchant/orders?status=&q=&page=&size=` trong `MerchantOrderController`; merchant id lấy từ phiên đăng nhập.
- `CustomerOrderRepository.search`: JPQL trả thẳng `OrderSummary` (projection, không load entity), sắp xếp theo `createdAt` giảm dần.
- V23 thêm index cho `status` và `created_at`, hai cột mà truy vấn lọc và sắp xếp. Build `CONCURRENTLY` để không khoá ghi trên bảng `orders`.

**Kiểm thử**
- Integration test (Testcontainers, 200 đơn): lọc `PAID` đúng số lượng, tìm `"nguyen"` không phân biệt hoa thường, trang 2 không trùng trang 1.
- `EXPLAIN` trên staging: dùng `idx_orders_created_at`, 12 ms.
