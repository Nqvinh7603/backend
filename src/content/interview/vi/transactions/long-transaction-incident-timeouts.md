---
title: "Một service thỉnh thoảng làm cả database chậm vài phút rồi tự hết. Bạn điều tra và đặt timeout thế nào?"
level: senior
access: pro
order: 440
subtopic: spring-transactional
tags: [incident, timeout, long-transaction, batch]
posts: [transaction-gay-hai-va-cach-tim]
related: [long-transaction-harm-idle-in-transaction, mvcc-read-view-innodb-postgresql, innodb-gap-lock-next-key-lock]
---

## Trả lời ngắn

Nghi đầu tiên là một **transaction lớn hoặc dài**: job UPDATE/DELETE hàng triệu dòng, hoặc transaction giữ khoá rồi treo; khi nó commit hay timeout thì mọi thứ "tự hết". Kiểm tra **lock wait, transaction già nhất, history list, replication lag** tại thời điểm sự cố, đối chiếu **lịch job**. Chặn bằng **timeout nhiều tầng** và **chia nhỏ việc ghi hàng loạt** thành lô commit riêng.

## 1. Đang xảy ra thì nhìn đâu?

- **MySQL**: `information_schema.innodb_trx` (transaction già, `trx_rows_locked`), `performance_schema.data_lock_waits`, `SHOW PROCESSLIST`.
- **PostgreSQL**: `pg_stat_activity` (`xact_start`, `wait_event_type = 'Lock'`), `pg_blocking_pids()`, `pg_locks`.

## 2. Sau sự cố thì tìm gì?

Slow query log, metric connection pool (thread đang chờ), replication lag, trace APM. Tìm **điểm chung về thời gian**: cron, deploy, báo cáo cuối ngày.

## 3. Vì sao kill transaction lớn không hết ngay?

InnoDB phải **rollback toàn bộ thay đổi** bằng undo, thường lâu bằng hoặc hơn thời gian đã chạy. Khoá **vẫn giữ** suốt quá trình rollback; restart server cũng phải rollback lại lúc recovery.

## 4. UPDATE hàng triệu dòng làm replica trễ, sửa sao?

Một transaction lớn được replicate **như một khối**; replica phải áp xong mới tiến. Chia lô:

```sql
UPDATE orders SET archived = true
WHERE id BETWEEN ? AND ?;        -- 1.000–5.000 dòng/lô, commit từng lô
```

Nghỉ ngắn giữa các lô, theo dõi lag và dừng khi vượt ngưỡng, ghi lại id cuối để chạy tiếp.

## 5. Đặt timeout theo tầng nào?

| Tầng | Ví dụ |
|---|---|
| Client/HTTP | Timeout gọi service, deadline |
| Pool | HikariCP `connectionTimeout` (~1–3 s) |
| Transaction | `@Transactional(timeout = 5)` |
| Câu lệnh | `statement_timeout` (PG), `max_execution_time` (MySQL SELECT) |
| Khoá | `lock_timeout`, `innodb_lock_wait_timeout` |
| Idle | `idle_in_transaction_session_timeout` |

## Tóm tắt

- Nghi transaction lớn/dài; đối chiếu lịch job.
- Xem lock wait, transaction già nhất, lag.
- Kill transaction lớn kích hoạt rollback dài.
- Chia lô có commit; timeout ở mọi tầng.

## Câu hỏi nối tiếp

- **Timeout tầng nào ngắn hơn?** Tầng trong ngắn hơn tầng ngoài, để lỗi rõ ràng thay vì client bỏ đi còn DB vẫn chạy.
- **Job báo cáo nặng chạy ở đâu?** Replica hoặc kho dữ liệu riêng, không trên primary.
- **Ngăn tái diễn?** Cảnh báo khi transaction quá N giây hoặc history list length vượt ngưỡng.
- **Bẫy:** "Kill là cách nhanh nhất." Với transaction lớn, kill kích hoạt rollback dài.
