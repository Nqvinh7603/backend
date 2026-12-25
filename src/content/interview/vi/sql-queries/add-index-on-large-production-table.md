---
title: "Bạn quyết định và thêm một index (kể cả unique) lên bảng 200 triệu dòng đang chạy production thế nào?"
level: senior
access: max
order: 490
subtopic: indexes
tier: extended
tags: [index, production, migration, flyway]
posts: [explain-analyze-postgres-thuc-hanh, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, sql-find-delete-duplicate-rows, slow-query-investigation-sql, composite-index-leftmost-prefix]
quiz:
  question: "PostgreSQL, bảng 200 triệu dòng đang nhận ghi liên tục. Cách thêm index mới an toàn nhất là gì?"
  options:
    - "`CREATE INDEX` thường vào giờ thấp điểm, vì nó chỉ khoá đọc chứ không khoá ghi"
    - "Tạo index trên replica rồi failover sang, vì primary không tạo index online được"
    - "`CREATE INDEX CONCURRENTLY` kèm `lock_timeout`; hỏng thì `DROP INDEX CONCURRENTLY`"
    - "`CREATE INDEX` trong transaction, thấy chậm thì `ROLLBACK` nên không có rủi ro"
  answer: 2
  why: "`CONCURRENTLY` không khoá ghi trong lúc build; hỏng thì để lại index INVALID cần drop rồi làm lại. `CREATE INDEX` thường vẫn cho đọc nhưng chặn mọi INSERT/UPDATE/DELETE suốt thời gian build."
  wrong:
    - "Ngược lại: `CREATE INDEX` thường vẫn cho đọc nhưng chặn mọi INSERT/UPDATE/DELETE cho tới khi build xong."
    - "Replica vật lý chỉ đọc, không tạo index riêng được. Primary thì build online được bằng `CONCURRENTLY`."
    - "Trong lúc build, mọi lệnh ghi vẫn bị chặn và request treo. `ROLLBACK` chỉ bỏ index, không lấy lại được khoảng thời gian đó."
---

## Trả lời ngắn

Chọn index bằng **số liệu** (truy vấn tốn tổng thời gian nhất), rồi tạo index **không khoá ghi**: `CREATE INDEX CONCURRENTLY` ở PostgreSQL, online DDL hoặc gh-ost ở MySQL.

```mermaid
flowchart TD
  A["Truy vấn tốn<br/>tổng thời gian nhất"] --> B["EXPLAIN ANALYZE<br/>trên dữ liệu thật"]
  B --> C["CREATE INDEX<br/>CONCURRENTLY"]
  C -->|"thành công"| D["Theo dõi lag,<br/>latency ghi"]
  C -->|"hỏng, INVALID"| E["DROP INDEX<br/>CONCURRENTLY"]
```


**3 ý phải nói:**

1. Chọn theo tổng thời gian, kiểm bằng `EXPLAIN ANALYZE`.
2. PostgreSQL: `CONCURRENTLY` kèm `lock_timeout`.
3. Theo dõi khi chạy, có sẵn kế hoạch rollback.

## 1. Lấy gì để quyết định?

Giống sửa đường: sửa đoạn nhiều xe kẹt nhất trong ngày, không phải đoạn có một vụ kẹt lâu nhất.

- Lấy truy vấn từ `pg_stat_statements`, xếp theo **số lần gọi × thời gian**.
- Thử index trên staging có dữ liệu cỡ thật, so `EXPLAIN ANALYZE` trước và sau.
- Nhớ: thêm index là ghi chậm hơn một chút.

## 2. Tạo trên PostgreSQL thế nào?

```sql
SET lock_timeout = '5s';
CREATE INDEX CONCURRENTLY idx_payment_ref ON payment (provider_ref);
-- hỏng giữa chừng: index INVALID → DROP INDEX CONCURRENTLY rồi làm lại
```

- Không chạy trong transaction (tách khỏi migration Flyway thường).
- Một transaction treo lâu sẽ chặn nó.
- Index unique: dọn dữ liệu trùng trước.

## 3. Còn MySQL?

| Cách | Ghi trong lúc tạo | Lưu ý |
|---|---|---|
| `ALGORITHM=INPLACE, LOCK=NONE` | Có | Vẫn cần khoá metadata ngắn |
| gh-ost / pt-osc | Có | Chép sang bảng mới, tránh replica bị trễ |

## Câu hỏi nối tiếp

- **Vì sao cần `lock_timeout`?** Lệnh DDL chờ khoá sẽ chặn mọi truy vấn xếp sau; timeout ngắn giúp bỏ cuộc sớm rồi thử lại.
- **Xoá index thừa an toàn thế nào?** `DROP INDEX CONCURRENTLY`; MySQL 8 có invisible index để thử ẩn trước.
- **Bẫy:** "`CONCURRENTLY` là không rủi ro." Nó chậm hơn, tốn I/O, có thể để lại index INVALID.
