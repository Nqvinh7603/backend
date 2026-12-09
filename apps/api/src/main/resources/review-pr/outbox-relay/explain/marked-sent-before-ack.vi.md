# Row bị đánh dấu SENT trước khi Kafka xác nhận

`kafkaTemplate.send()` là bất đồng bộ: nó trả về `CompletableFuture` ngay khi record nằm trong buffer bộ nhớ của producer. Vòng lặp đánh dấu row `SENT` ngay lập tức và transaction commit sau đó một chút, trước khi broker nào xác nhận gì. Kafka không kết nối được lâu hơn `delivery.timeout.ms` (mặc định 2 phút) thì các future fail mà không ai đọc; pod bị OOM-kill khi record còn trong buffer thì chúng biến mất. Cả hai trường hợp, row ghi `SENT` còn event thì mất hẳn; `acks: all` cũng vô ích khi không ai đọc kết quả.

Sửa: chỉ đánh dấu row sau khi send thành công. Gom các future, chờ có timeout, đánh dấu những cái đã xong, gặp lỗi đầu tiên thì dừng và để phần còn lại `PENDING` cho lần chạy sau. Đó là at-least-once, nên consumer phải loại trùng theo `event-id`.
