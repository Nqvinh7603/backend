---
title: "FOR UPDATE SKIP LOCKED dùng để làm gì và có cạm bẫy gì?"
level: mid
access: pro
order: 240
subtopic: database-locks
tags: [skip-locked, queue, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi]
related: [database-deadlock-prevention, concurrent-seat-booking-no-double-sell]
---

## Trả lời ngắn

**`SELECT ... FOR UPDATE SKIP LOCKED`** khoá các dòng thoả điều kiện nhưng **bỏ qua dòng đang bị transaction khác khoá**, thay vì chờ. Nhờ vậy **nhiều worker** cùng lấy việc từ một bảng mà không giẫm chân nhau: hàng đợi job, outbox relay, tự xếp ghế trống. Có trên PostgreSQL 9.5+ và MySQL 8.0+.

## 1. Một worker lấy việc thế nào?

```sql
BEGIN;
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at
LIMIT 10
FOR UPDATE SKIP LOCKED;          -- worker khác nhận 10 việc khác
-- xử lý, rồi
UPDATE job SET status = 'DONE' WHERE id = ANY(:ids);
COMMIT;
```

## 2. Cạm bẫy là gì?

- **Kết quả cố ý không đầy đủ**: dùng để "lấy việc bất kỳ còn trống", không dùng để đếm hay kiểm "còn chỗ không"; dòng bị khoá coi như không tồn tại.
- **Giữ khoá suốt lúc xử lý**: job lâu hoặc gọi API ngoài thì transaction dài, giữ connection.
- **Không FIFO tuyệt đối** giữa các worker.
- **Cần index** hợp với `WHERE` + `ORDER BY` (ví dụ partial index `WHERE status = 'PENDING'`), không thì mỗi lần quét qua hàng loạt dòng đã khoá/đã xong.
- **PostgreSQL**: bảng hàng đợi UPDATE/DELETE liên tục sinh nhiều dead tuple, cần autovacuum mạnh tay.

## 3. Job chạy lâu thì làm sao?

Nhận việc rồi **commit ngay**, xử lý ngoài transaction:

1. `UPDATE job SET status = 'PROCESSING', locked_until = now() + interval '5 min'` cho các id vừa chọn, commit.
2. Xử lý ngoài transaction.
3. Job thu hồi việc có `locked_until` quá hạn.

## 4. `NOWAIT` khác gì?

`NOWAIT` **báo lỗi ngay** nếu dòng bị khoá; hợp khi muốn fail fast cho người dùng. `SKIP LOCKED` thì lặng lẽ bỏ qua.

## Tóm tắt

- `SKIP LOCKED`: khoá dòng trống, bỏ qua dòng đang bị khoá.
- Hợp cho hàng đợi job, outbox, xếp ghế.
- Không dùng để đếm hay kiểm tra tồn tại.
- Job lâu: nhận việc, commit, xử lý ngoài transaction.

## Câu hỏi nối tiếp

- **Sao không dùng Kafka/RabbitMQ?** Được, nhưng hàng đợi trong DB cho phép ghi job cùng transaction nghiệp vụ, không cần hạ tầng thêm khi tải vừa phải.
- **Tự xếp ghế cho khách?** `SKIP LOCKED` rải tranh chấp ra nhiều dòng thay vì dồn vào một ghế.
- **Worker chết giữa chừng?** Transaction rollback, khoá nhả, việc quay về `PENDING`; với cách `locked_until` thì job thu hồi lo.
- **Bẫy:** "`SKIP LOCKED` an toàn cho mọi truy vấn đọc." Nó bỏ sót dữ liệu một cách có chủ đích.
