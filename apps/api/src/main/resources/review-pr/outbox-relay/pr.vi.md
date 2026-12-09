`OrderService` đã ghi event vào bảng `outbox_event` trong cùng transaction với thay đổi đơn hàng (PR #702). PR này thêm phần đẩy các event đó lên Kafka cho payment, shipping và notification đọc.

**Thay đổi**
- `OutboxRelay.publishPending`: mỗi 500 ms lấy các event `PENDING` theo thứ tự id, gửi lên topic ghi trong row, kèm header `event-id` và `event-type`, rồi đánh dấu `SENT` (`@EnableScheduling` đã bật sẵn cho các job khác).
- Relay chạy trên cả 3 pod của order-service, nên không có single point of failure: pod nào chết thì pod khác vẫn đẩy tiếp.
- Producer cấu hình `acks: all` và `enable.idempotence: true` để Kafka không mất và không ghi trùng message.
- `purgeSent` chạy lúc 03:30 hằng ngày, xoá event đã gửi quá 7 ngày để bảng không phình.

**Kiểm thử**
- Tạo 500 đơn trên môi trường local: 500 event lên topic `order-events` trong vòng 1 giây.
- Restart Kafka trong lúc chạy: relay tiếp tục gửi sau khi Kafka lên lại.
