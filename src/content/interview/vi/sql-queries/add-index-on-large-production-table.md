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

Chọn index cho truy vấn tốn tổng thời gian nhất, rồi tạo mà không khoá ghi: `CREATE INDEX CONCURRENTLY` ở PostgreSQL, online DDL hoặc gh-ost ở MySQL.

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
3. Theo dõi khi chạy, có kế hoạch rollback.

## 1. Chọn truy vấn cần index từ `pg_stat_statements`

Một báo cáo chạy 40 giây, ngày ba lần, tốn 120 giây. Một câu tra thanh toán chỉ 5 ms nhưng chạy 2 triệu lần, tốn 10.000 giây. Xếp theo tổng thời gian thì câu thứ hai đáng làm trước.

Thử index trên staging có lượng dữ liệu tương đương và so `EXPLAIN ANALYZE` trước, sau. Mỗi index thêm vào đều làm ghi chậm đi một chút.

## 2. Tạo bằng `CREATE INDEX CONCURRENTLY` trên PostgreSQL

```sql
SET lock_timeout = '5s';
CREATE INDEX CONCURRENTLY idx_payment_ref ON payment (provider_ref);
-- hỏng giữa chừng: index INVALID → DROP INDEX CONCURRENTLY rồi làm lại
```

Lệnh này không chạy được trong transaction, nên tách thành một migration Flyway riêng. Nó còn phải chờ các transaction cũ kết thúc; chờ quá 5 giây thì lệnh bị huỷ và có thể để lại index INVALID. Xem `pg_stat_activity` trước khi chạy.

Với index unique, dọn dữ liệu trùng trước. Còn một cặp trùng là lệnh hỏng.

## 3. Online DDL và gh-ost trên MySQL

`ALGORITHM=INPLACE, LOCK=NONE` cho ghi bình thường trong lúc tạo, chỉ cần khoá metadata ngắn. Nhược điểm là replica phải chạy lại cả lệnh nên có thể trễ lâu. Bảng 200 triệu dòng có replica phục vụ đọc thì nên dùng gh-ost: nó chép dần sang bảng mới và tự chậm lại khi replica trễ.

## Câu hỏi nối tiếp

- **Vì sao cần `lock_timeout`?** DDL cần khoá mạnh như `ALTER TABLE` mà đứng chờ thì mọi truy vấn đến sau phải chờ theo. Timeout ngắn giúp bỏ cuộc sớm rồi thử lại.
- **Xoá index thừa an toàn thế nào?** `DROP INDEX CONCURRENTLY`; MySQL 8 có invisible index để thử ẩn trước.
- **Bẫy:** Chạy `CONCURRENTLY` rồi không kiểm lại. Nếu lệnh hỏng, index INVALID không giúp truy vấn nào nhưng vẫn có thể làm chậm lệnh ghi.
