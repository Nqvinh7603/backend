---
title: "Một service thỉnh thoảng làm cả database chậm vài phút rồi tự hết. Bạn điều tra và đặt timeout thế nào?"
level: senior
access: max
order: 460
subtopic: spring-transactional
tier: extended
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
  wrong:
    - "Kill chỉ bắt đầu rollback. InnoDB phải hoàn tác từng dòng đã sửa và giữ khoá cho tới khi xong."
    - "Đó là thời gian transaction khác chịu chờ khoá trước khi báo lỗi, không phải lúc job bị kill nhả khoá."
    - "Khoá thuộc về transaction đang rollback và nhả khi rollback xong. Chạy lại job không phải thứ nhả khoá."
---

## Trả lời ngắn

Nghi đầu tiên là **một transaction lớn** (job sửa hàng triệu dòng) giữ khoá, xong thì "tự hết". Tìm **transaction già nhất**, đối chiếu **lịch job**, rồi **chia lô** và đặt **timeout nhiều tầng**.

```mermaid
flowchart TD
  S["DB chậm vài phút<br/>rồi tự hết"] --> N["Nghi transaction lớn hoặc dài"]
  N --> L["Xem lock wait,<br/>transaction già nhất, lag"]
  L --> J["Đối chiếu lịch job,<br/>cron, deploy"]
  J --> F["Chia lô có commit,<br/>timeout mọi tầng"]
```






**3 ý phải nói:**

1. Tìm transaction già nhất.
2. Kill thì phải chờ rollback.
3. Chia lô, timeout mọi tầng.

## 1. Đang xảy ra thì nhìn đâu?

Giống tắc đường: tìm chiếc xe tải đang chắn ngang, không phải đếm xe đang chờ.

- **MySQL**: `information_schema.innodb_trx` (transaction già), `performance_schema.data_lock_waits`.
- **PostgreSQL**: `pg_stat_activity` (`xact_start`), `pg_blocking_pids()`.

Sau sự cố: tìm điểm trùng thời gian với cron, deploy, báo cáo cuối ngày.

## 2. Vì sao kill không hết ngay?

InnoDB phải **hoàn tác từng thay đổi** bằng undo log, thường lâu bằng thời gian đã chạy, và **vẫn giữ khoá** suốt lúc đó. Cách bền là chia lô:

```sql
UPDATE orders SET archived = true
WHERE id BETWEEN ? AND ?;   -- 1.000–5.000 dòng/lô, commit từng lô
```

## 3. Đặt timeout ở tầng nào?

| Tầng | Ví dụ |
|---|---|
| Pool | HikariCP `connectionTimeout` |
| Transaction | `@Transactional(timeout = 5)` |
| Câu lệnh | `statement_timeout` (PG) |
| Khoá | `lock_timeout`, `innodb_lock_wait_timeout` |

## Câu hỏi nối tiếp

- **Timeout tầng nào ngắn hơn?** Tầng trong ngắn hơn tầng ngoài, để lỗi rõ ràng.
- **Báo cáo nặng chạy ở đâu?** Trên replica hoặc kho dữ liệu riêng.
- **Bẫy:** "Kill là cách nhanh nhất." Với transaction lớn, kill kéo theo rollback dài.
