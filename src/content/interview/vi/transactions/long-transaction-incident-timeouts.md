---
title: "Một service thỉnh thoảng làm cả database chậm vài phút rồi tự hết. Bạn điều tra và đặt timeout thế nào?"
level: senior
access: pro
order: 170
tags: [incident, timeout, long-transaction, batch]
posts: [transaction-gay-hai-va-cach-tim]
related: [long-transaction-harm-idle-in-transaction, mvcc-read-view-innodb-postgresql, innodb-gap-lock-next-key-lock]
---

## Trả lời ngắn

Nghi đầu tiên là một transaction lớn hoặc dài: job UPDATE/DELETE hàng triệu dòng, hoặc transaction giữ khoá rồi treo; khi nó commit hay timeout thì mọi thứ "tự hết". Kiểm tra lock wait, transaction già nhất, history list/replication lag tại thời điểm sự cố, đối chiếu lịch job. Chặn bằng timeout nhiều tầng và chia nhỏ việc ghi hàng loạt thành lô commit riêng.

## Giải thích sâu

Điều tra khi đang xảy ra:

- MySQL: `information_schema.innodb_trx` (transaction già, số dòng khoá `trx_rows_locked`), `performance_schema.data_lock_waits`, `SHOW PROCESSLIST`.
- PostgreSQL: `pg_stat_activity` (`xact_start`, `wait_event_type = 'Lock'`), `pg_blocking_pids()`, `pg_locks`.
- Sau sự cố: slow query log, metric connection pool (pending threads), replication lag, APM trace; tìm điểm chung về thời gian (cron, deploy, báo cáo cuối ngày).

Vì sao kill một transaction lớn trên MySQL không giải quyết ngay: InnoDB phải rollback toàn bộ thay đổi bằng undo, thường lâu bằng hoặc hơn thời gian đã chạy; khoá vẫn giữ trong suốt quá trình rollback, restart server cũng phải rollback lại lúc recovery.

Sửa UPDATE hàng triệu dòng làm replica trễ: một transaction lớn được replicate như một khối, replica phải áp xong mới tiến. Chia lô 1.000–5.000 dòng theo khoá chính (`WHERE id BETWEEN ? AND ?` hoặc keyset), commit từng lô, nghỉ ngắn giữa các lô, theo dõi lag và dừng khi vượt ngưỡng; có thể resume nhờ ghi lại id cuối.

Timeout theo tầng:

| Tầng | Ví dụ |
|---|---|
| Client/HTTP | Timeout gọi service, deadline |
| Pool | HikariCP `connectionTimeout` (~1–3 s) |
| Transaction | `@Transactional(timeout = 5)` |
| Câu lệnh | `statement_timeout` (PG), `max_execution_time` (MySQL SELECT) |
| Khoá | `lock_timeout`, `innodb_lock_wait_timeout` |
| Idle | `idle_in_transaction_session_timeout` |

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: đặt timeout tầng trong ngắn hơn tầng ngoài, để lỗi rõ ràng thay vì client bỏ đi còn DB vẫn chạy.
- Hỏi tiếp: job báo cáo nặng chạy ở đâu? Replica hoặc kho dữ liệu riêng, không trên primary.
- **Hiểu lầm thường gặp:** kill là cách nhanh nhất. Với transaction lớn, kill kích hoạt rollback dài.
