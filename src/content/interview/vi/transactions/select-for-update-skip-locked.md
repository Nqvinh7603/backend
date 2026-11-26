---
title: "FOR UPDATE SKIP LOCKED dùng để làm gì và có cạm bẫy gì?"
level: mid
access: pro
order: 110
tags: [skip-locked, queue, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi]
related: [database-deadlock-prevention, concurrent-seat-booking-no-double-sell]
---

## Trả lời ngắn

`SELECT ... FOR UPDATE SKIP LOCKED` khoá các dòng thoả điều kiện nhưng bỏ qua dòng đang bị transaction khác khoá, thay vì chờ. Nhờ vậy nhiều worker cùng lấy việc từ một bảng mà không giẫm chân nhau: hàng đợi job, outbox relay, tự động xếp ghế còn trống. Có trên PostgreSQL 9.5+ và MySQL 8.0+.

## Giải thích sâu

```sql
BEGIN;
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at
LIMIT 10
FOR UPDATE SKIP LOCKED;
-- xử lý, rồi
UPDATE job SET status = 'DONE' WHERE id = ANY(:ids);
COMMIT;
```

Cạm bẫy:

- Kết quả không nhất quán theo định nghĩa: dùng để "lấy việc bất kỳ còn trống", không dùng để đếm hay kiểm tra "còn chỗ không" (dòng bị khoá bị coi như không tồn tại).
- Giữ khoá suốt thời gian xử lý: nếu job chạy lâu hoặc gọi API ngoài thì transaction dài, giữ connection. Thay vào đó nhận việc bằng cách UPDATE sang `PROCESSING` kèm `locked_until` rồi commit ngay, xử lý ngoài transaction, có job thu hồi việc quá hạn.
- Không đảm bảo thứ tự FIFO tuyệt đối giữa các worker.
- Cần index hợp với `WHERE` + `ORDER BY` (ví dụ partial index `WHERE status = 'PENDING'`), nếu không mỗi lần quét qua hàng loạt dòng đã khoá/đã xong.
- PostgreSQL: bảng hàng đợi UPDATE/DELETE liên tục sinh nhiều dead tuple, cần autovacuum mạnh tay.

Biến thể `NOWAIT`: báo lỗi ngay nếu dòng bị khoá, hợp khi muốn fail fast cho người dùng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao không dùng Kafka/RabbitMQ? Được, nhưng hàng đợi trong DB cho phép ghi job cùng transaction nghiệp vụ, không cần hạ tầng thêm khi tải vừa phải.
- Ý Senior: tự xếp ghế cho khách bằng `SKIP LOCKED` rải tranh chấp ra nhiều dòng thay vì dồn vào một ghế.
- **Hiểu lầm thường gặp:** `SKIP LOCKED` an toàn cho mọi truy vấn đọc. Nó bỏ sót dữ liệu một cách có chủ đích.
