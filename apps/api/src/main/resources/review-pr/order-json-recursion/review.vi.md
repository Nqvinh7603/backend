**Request changes.** Endpoint mới serialize một đồ thị entity hai chiều nên lần gọi nào cũng lỗi, còn thay đổi EAGER làm chậm mọi query đơn hàng khác chỉ để né một vấn đề mà DTO tránh được.

**Chặn merge**
- `OrderController.java:26` trả entity `Order` và `OrderItem.java:52` mở `getOrder()`: Jackson lặp order, items, order tới khi lỗi, lần gọi nào cũng hỏng.

**Nên sửa**
- `Order.java:37` đặt `items` là EAGER cho cả ứng dụng: `listForCustomer` giờ chạy thêm một SELECT cho mỗi đơn (N+1) để lấy dữ liệu nó không hề đọc.

**Điểm tốt**
- `getOrder` chỉ đọc và đổi id không tồn tại thành `OrderNotFoundException` có sẵn (404).
- `OrderItem` giữ `setOrder` ở mức package-private, quan hệ vẫn chỉ được quản lý qua `Order.addItem`.

**Test nên thêm**
- `@WebMvcTest` (hoặc `MockMvc` với JSON mapper thật) gọi `GET /api/admin/orders/1` cho đơn có 2 món, mong nhận 200 kèm các trường của món. Hiện test này sẽ đỏ.
- Test đếm query cho `listForCustomer` với 10 đơn, mong đúng 1 câu lệnh.
