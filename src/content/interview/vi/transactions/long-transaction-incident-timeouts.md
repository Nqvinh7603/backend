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

Nghi trước tiên một transaction lớn giữ khoá, ví dụ job sửa hàng triệu dòng. Nó chạy xong thì database hết chậm. Tìm ra job đó rồi chia nhỏ.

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

## 1. Tìm transaction già nhất khi database đang chậm

Danh sách session lúc đó thường đầy câu lệnh đang chờ khoá. Phần lớn chỉ xếp hàng, hãy lần ngược về session chặn chúng:

- MySQL: `information_schema.innodb_trx` cho biết transaction mở từ lúc nào, `performance_schema.data_lock_waits` cho biết ai chờ ai.
- PostgreSQL: `pg_stat_activity` (cột `xact_start`) và `pg_blocking_pids()`.

Sự cố đã qua thì đối chiếu giờ bị chậm với cron, deploy và báo cáo cuối ngày.

## 2. Kill job trên InnoDB vẫn phải chờ rollback

Job đã chạy 20 phút thì InnoDB phải hoàn tác từng thay đổi bằng undo log. Việc này có thể lâu cỡ thời gian đã chạy, và khoá vẫn bị giữ tới khi xong. Muốn khỏi lặp lại thì chia lô:

```sql
UPDATE orders SET archived = true
WHERE id BETWEEN ? AND ?;   -- 1.000–5.000 dòng/lô, commit từng lô
```

Mỗi lô chỉ giữ khoá trong chốc lát, job dừng giữa chừng thì chạy tiếp từ lô dang dở.

## 3. Timeout cho pool, transaction, câu lệnh và khoá

| Tầng | Ví dụ |
|---|---|
| Pool | HikariCP `connectionTimeout` |
| Transaction | `@Transactional(timeout = 5)` |
| Câu lệnh | `statement_timeout` (PG) |
| Khoá | `lock_timeout`, `innodb_lock_wait_timeout` |

Đặt tầng trong ngắn hơn tầng ngoài. Chờ khoá hết hạn trước transaction thì log báo đúng nguyên nhân.

## Câu hỏi nối tiếp

- **`connectionTimeout` giới hạn gì?** Thời gian chờ lấy connection từ pool, không giới hạn câu SQL.
- **Báo cáo nặng chạy ở đâu?** Trên replica hoặc kho dữ liệu riêng.
- **Bẫy:** Kill ngay mà chưa xem transaction đã sửa bao nhiêu dòng. Job sắp xong thì rollback có khi làm sự cố kéo dài thêm.
