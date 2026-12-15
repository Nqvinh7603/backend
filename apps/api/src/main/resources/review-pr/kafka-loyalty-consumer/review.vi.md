**Request changes.** Như hiện tại, consumer vừa có thể mất event vừa có thể cộng điểm hai lần, số dư của khách lệch theo cả hai chiều.

**Chặn merge**
- `OrderPaidListener.java:28` cùng `application.yml:15-16`: việc giao cho executor trong khi auto-commit commit offset ở lần poll sau; restart là mất mọi event còn trong hàng đợi (at-most-once). Xử lý đồng bộ, để container commit.
- `OrderPaidListener.java:18`: fixed pool có hàng đợi không giới hạn, 8 thread phá thứ tự trong partition.
- `LoyaltyService.java:27` và `:31`: không có event id nên gửi lại là cộng thêm; đọc, cộng, ghi làm mất cập nhật đồng thời. Ghi event id trong cùng transaction, cộng nguyên tử bằng SQL.

**Nên sửa**
- `OrderPaidListener.java:36-37`: `catch (Exception)` rồi log warn biến sự cố DB thành event bị bỏ qua. Để exception tới `DefaultErrorHandler` có backoff và DLT.

**Điểm tốt**
- Quy đổi điểm dùng `BigDecimal`, `RoundingMode.DOWN` và `longValueExact()`, không dùng số thực.
- Payload parse thành `OrderPaidEvent` có kiểu ngay trong listener.

**Test nên thêm**
- Integration test với Kafka trong Testcontainers: publish cùng một record `order.paid` hai lần, số dư chỉ tăng một lần.
- Kill consumer sau khi poll, trước khi xử lý, khởi động lại: không event nào bị mất.
