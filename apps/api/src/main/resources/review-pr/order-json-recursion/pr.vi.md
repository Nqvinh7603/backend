Nhân viên hỗ trợ cần xem chi tiết một đơn, gồm cả các món trong đơn.

**Thay đổi**
- `GET /api/admin/orders/{id}` trả thẳng `Order`, nên JSON tự có đủ mọi trường hiện tại và cả trường thêm sau này, không phải viết DTO riêng.
- `Order.items` chuyển sang `FetchType.EAGER` để danh sách món luôn được nạp cùng đơn, tránh `LazyInitializationException` khi serialize.
- `OrderItem`: thêm getter để Jackson đọc được các trường.
- `OrderService.getOrder`: tìm đơn theo id, không có thì ném `OrderNotFoundException` (đã map sang 404).

**Kiểm thử**
- Unit test `OrderService.getOrder`: trả đúng đơn có 3 món; id không tồn tại ném `OrderNotFoundException`.
