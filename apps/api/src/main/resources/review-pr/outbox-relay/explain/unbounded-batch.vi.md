# Relay nạp toàn bộ row đang chờ trong một lần

`findByStatusOrderByIdAsc` không có giới hạn. Bình thường chỉ vài row đang chờ, nhưng Kafka mất kết nối 30 phút ở mức 300 event/s là 540.000 row nằm chờ. Lần chạy kế tiếp nạp tất cả thành managed entity trong một transaction, đẩy 540.000 record vào producer (`send()` bị block khi `buffer.memory`, mặc định 32 MB, đầy) và flush 540.000 lệnh update lúc commit. Đó là một transaction kéo dài nhiều phút và heap tăng vọt, và lỗi ở gần cuối làm rollback cả lô, rồi cả lô bị gửi lại.

Sửa: mỗi lần chạy chỉ lấy một lô có giới hạn, ví dụ `findTop500ByStatusOrderByIdAsc` hoặc tham số `Limit`, commit theo từng lô và lặp khi còn nhận đủ lô. Thêm index trên `(status, id)`, hoặc partial index `WHERE status = 'PENDING'`, để query vẫn rẻ khi row `SENT` tích tụ.
