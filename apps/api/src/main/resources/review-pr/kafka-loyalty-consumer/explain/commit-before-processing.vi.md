# Offset được commit trước khi message xử lý xong

Với `enable-auto-commit: true`, Kafka client tự commit trong `poll()`, mỗi giây một lần, offset của mọi record mà lần poll trước đã trả về. Listener chỉ đẩy việc vào executor rồi return ngay, nên lần poll kế tiếp commit cả những record còn nằm trong hàng đợi của executor. Pod bị kill khi deploy hay OOM thì các record đó mất hẳn: đã commit nhưng chưa xử lý, tức at-most-once.

`newFixedThreadPool(8)` còn có hàng đợi không giới hạn: consumer lag 2 triệu record là 2 triệu task trên heap. Tám thread chạy song song phá thứ tự trong một partition, và hai event của cùng một khách có thể cộng điểm cùng lúc. Thêm `auto-offset-reset: earliest`: group mới (hay offset đã hết hạn) đọc lại cả phần topic còn trong retention.

Sửa: xử lý đồng bộ trong listener, `enable-auto-commit: false` (mặc định của Spring Kafka, container commit sau khi listener trả về), muốn nhanh hơn thì thêm partition và tăng `concurrency`. Sau khi sửa, cấu hình này giao at-least-once: record có thể được xử lý lại, nên handler phải idempotent.
