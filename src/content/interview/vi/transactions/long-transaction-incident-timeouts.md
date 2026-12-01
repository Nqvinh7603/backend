---
title: "Một service thỉnh thoảng làm cả database chậm vài phút rồi tự hết. Bạn điều tra và đặt timeout thế nào?"
level: senior
access: pro
order: 440
subtopic: spring-transactional
tags: [incident, timeout, long-transaction, batch]
posts: [transaction-gay-hai-va-cach-tim]
related: [long-transaction-harm-idle-in-transaction, mvcc-read-view-innodb-postgresql, innodb-gap-lock-next-key-lock]
quiz:
  question: "Một job UPDATE 5 triệu dòng đã chạy 20 phút và đang giữ khoá. Bạn kill nó trên InnoDB. Khoá được nhả khi nào?"
  options:
    - "Ngay lập tức, vì kill huỷ transaction tức thì"
    - "Sau `innodb_lock_wait_timeout`, mặc định 50 giây"
    - "Khi job được khởi động lại và commit xong"
    - "Sau khi rollback bằng undo xong, có thể lâu cỡ thời gian đã chạy"
  answer: 3
  why: "InnoDB phải hoàn tác từng thay đổi bằng undo log và giữ khoá suốt lúc rollback, thường lâu cỡ thời gian đã chạy. Vì vậy cách bền là chia lô 1.000–5.000 dòng và commit từng lô."
---

## Trả lời ngắn

Nghi đầu tiên là một **transaction lớn hoặc dài** (job UPDATE/DELETE hàng triệu dòng, transaction giữ khoá rồi treo): nó commit hay timeout thì mọi thứ "tự hết". Xem **lock wait, transaction già nhất, replication lag** lúc sự cố, đối chiếu **lịch job**, rồi chặn bằng **timeout nhiều tầng** và **chia lô**.

```mermaid
flowchart TD
  S["DB chậm vài phút<br/>rồi tự hết"] --> N["Nghi transaction lớn hoặc dài"]
  N --> L["Xem lock wait,<br/>transaction già nhất, lag"]
  L --> J["Đối chiếu lịch job,<br/>cron, deploy"]
  J --> F["Chia lô có commit,<br/>timeout mọi tầng"]
```

**3 ý phải nói:**

1. Đang xảy ra thì xem **`innodb_trx`**, `data_lock_waits` (MySQL) hoặc **`pg_stat_activity`**, `pg_blocking_pids()` (PostgreSQL); tìm **điểm chung về thời gian** với job.
2. **Kill transaction lớn** không hết ngay: InnoDB phải **rollback bằng undo**, thường lâu bằng thời gian đã chạy, và khoá vẫn giữ suốt lúc đó.
3. **Chia lô** 1.000–5.000 dòng, commit từng lô (replica cũng hết trễ), và **timeout ở mọi tầng**: HTTP, pool, transaction, câu lệnh, khoá, idle.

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

## Câu hỏi nối tiếp

- **Timeout tầng nào ngắn hơn?** Tầng trong ngắn hơn tầng ngoài, để lỗi rõ ràng thay vì client bỏ đi còn DB vẫn chạy.
- **Job báo cáo nặng chạy ở đâu?** Replica hoặc kho dữ liệu riêng, không trên primary.
- **Ngăn tái diễn?** Cảnh báo khi transaction quá N giây hoặc history list length vượt ngưỡng.
- **Bẫy:** "Kill là cách nhanh nhất." Với transaction lớn, kill kích hoạt rollback dài.
