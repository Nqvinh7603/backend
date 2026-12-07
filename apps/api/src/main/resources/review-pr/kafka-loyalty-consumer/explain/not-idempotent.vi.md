# Cộng điểm không chống trùng, không chống ghi đè đồng thời

Sau khi commit offset đúng (sau xử lý), một record vẫn có thể đến lại: consumer xử lý xong nhưng chưa kịp commit thì rebalance hay restart; phía gửi retry khi không bật idempotence (producer Kafka bật mặc định từ 3.0, nhưng order-service có thể cấu hình khác). `addPoints(customerId, amount)` không nhận id của event hay đơn, nên mỗi lần lặp lại cộng điểm thêm một lần.

Còn lost update: `account.addPoints(points)` đọc số điểm vào Java, cộng, rồi Hibernate ghi giá trị tuyệt đối. Hai event của cùng một khách chạy song song (8 thread của executor, hay hai partition) cùng đọc 100 điểm, cùng ghi 100 + x: mất một lần cộng.

Sửa: truyền `eventId` (hoặc `orderId`), ghi vào bảng `processed_event` có khoá chính là id đó trong cùng transaction với việc cộng điểm; insert trùng khoá thì bỏ qua. Cộng bằng một câu nguyên tử `update loyalty_account set points = points + :delta where customer_id = :id` (hoặc cột `@Version` và retry). Cách khác: sổ điểm có `unique (order_id)`, số dư tính từ sổ.
