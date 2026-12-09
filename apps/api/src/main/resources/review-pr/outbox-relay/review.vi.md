**Request changes.** Phía ghi outbox đã đúng, nhưng relay này đánh mất chính đảm bảo mà outbox sinh ra để giữ: một row có thể bị đánh dấu `SENT` cho event mà Kafka chưa từng lưu.

**Chặn merge**
- `OutboxRelay.java:48` và `:49`: `send()` bất đồng bộ và future bị bỏ qua; row bị đánh dấu `SENT` và commit trước khi có ack, nên broker sự cố hay pod bị kill là mất event vĩnh viễn.

**Nên sửa**
- `OutboxRelay.java:36`: job chạy trên cả 3 pod mà không có lock hay claim; các lần chạy chồng nhau gửi cùng một row 2 đến 3 lần, xen kẽ nhau.
- `OutboxRelay.java:44` và `:45`: record không có key; event của một đơn rải ra nhiều partition và bị xử lý sai thứ tự.
- `OutboxRepository.java:11`: query không giới hạn; sau một lần Kafka sự cố, một lần chạy nạp cả backlog vào một transaction.

**Điểm tốt**
- Cấu hình producer đúng (`acks: all`, idempotence, tối đa 5 in-flight), và mỗi record mang header `event-id` để consumer loại trùng.
- Row được đọc theo thứ tự id; job purge giữ bảng gọn.

**Test nên thêm**
- Testcontainers Kafka + Postgres: dừng broker, chạy relay, chờ quá `delivery.timeout.ms`; assert các row vẫn `PENDING` và được gửi sau khi broker chạy lại.
- Chạy hai instance relay trên cùng bảng: assert mỗi `event-id` xuất hiện đúng một lần trên topic.
