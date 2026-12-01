---
title: "Bạn quyết định và thêm một index (kể cả unique) lên bảng 200 triệu dòng đang chạy production thế nào?"
level: senior
access: pro
order: 480
subtopic: indexes
tags: [index, production, migration]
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
---

## Trả lời ngắn

Quyết định bằng **bằng chứng** (truy vấn tốn tổng thời gian nhất, plan trước/sau trên dữ liệu cỡ thật), rồi tạo index **không khoá ghi**: `CREATE INDEX CONCURRENTLY` ở PostgreSQL, online DDL hoặc gh-ost ở MySQL.

```mermaid
flowchart TD
  A["Truy vấn tốn<br/>tổng thời gian nhất"] --> B["EXPLAIN ANALYZE<br/>trên dữ liệu thật"]
  B --> C["CREATE INDEX<br/>CONCURRENTLY"]
  C -->|"thành công"| D["Theo dõi lag,<br/>latency ghi"]
  C -->|"hỏng, INVALID"| E["DROP INDEX<br/>CONCURRENTLY"]
```

**3 ý phải nói:**

1. Chọn index theo **tổng thời gian truy vấn**, kiểm chứng bằng `EXPLAIN ANALYZE` trên dữ liệu thật, tính cả **giá khi ghi**.
2. PostgreSQL: **`CONCURRENTLY` + `lock_timeout`**; hỏng thì `DROP INDEX CONCURRENTLY`; index unique thì **dọn trùng trước**.
3. MySQL: **online DDL vẫn cần MDL**, gh-ost tránh lag replica; chạy ngoài giờ cao điểm, có sẵn **kế hoạch rollback**.

## 1. Lấy gì để quyết định có thêm index?

1. Lấy truy vấn từ `pg_stat_statements` hoặc slow query log, xếp theo **tổng thời gian** (số lần gọi × thời gian trung bình), không chỉ theo câu chậm nhất.
2. Thử index trên staging có dữ liệu cỡ thật, hoặc dùng `hypopg` (index giả định), rồi so `EXPLAIN ANALYZE`.
3. Xem index mới có trùng hoặc gộp được với index sẵn có không, và bảng ghi nhiều cỡ nào.

## 2. Tạo trên PostgreSQL thế nào?

```sql
SET lock_timeout = '5s';
CREATE UNIQUE INDEX CONCURRENTLY uq_payment_ref ON payment (provider_ref);
-- Hỏng giữa chừng: index ở trạng thái INVALID, phải dọn
-- DROP INDEX CONCURRENTLY uq_payment_ref;
```

- **Quét bảng hai lần** và chờ mọi transaction cũ xong: một transaction treo cả ngày sẽ chặn nó.
- **Không chạy trong transaction block**: tách khỏi migration Flyway thường hoặc đánh dấu non-transactional.
- **Unique**: dọn dữ liệu trùng trước; trùng mới lọt vào lúc build thì index thành INVALID.

## 3. Còn MySQL?

| Cách | Ghi đồng thời | Lưu ý |
|---|---|---|
| `ALGORITHM=INPLACE, LOCK=NONE` | Có | Vẫn cần metadata lock (MDL) ngắn ở đầu và cuối |
| gh-ost / pt-osc | Có | Chép bảng song song, đổi tên ở cuối; tránh lag replica |

Một truy vấn dài đang giữ MDL sẽ làm mọi truy vấn sau **xếp hàng** sau lệnh DDL.

## 4. Theo dõi gì khi chạy?

- I/O, CPU, **replication lag**, tiến độ qua `pg_stat_progress_create_index`.
- Sau khi xong: plan có dùng index không, latency ghi có tăng không.
- Có người trực và kế hoạch rollback.

## Câu hỏi nối tiếp

- **Xoá index thừa an toàn thế nào?** `DROP INDEX CONCURRENTLY`; MySQL 8 có invisible index để thử ẩn trước khi xoá.
- **Vì sao nhắc `lock_timeout`?** DDL chờ khoá sẽ chặn mọi truy vấn xếp sau nó; timeout ngắn giúp bỏ cuộc sớm rồi thử lại.
- **Bẫy:** "`CONCURRENTLY` là không có rủi ro." Nó chậm hơn, tốn I/O, có thể để lại index INVALID và vẫn bị transaction dài chặn.

::::deep[MDL, replica và migration tool]
Trên replica MySQL, DDL được áp tuần tự nên một lệnh build index lâu gây lag tương ứng; gh-ost đọc binlog để chép thay đổi sang bảng bóng, nên replica chỉ thấy các lệnh DML nhỏ. Với Flyway, migration chứa `CREATE INDEX CONCURRENTLY` cần chạy ngoài transaction (cấu hình non-transactional cho file đó). Trong PostgreSQL, tiến độ từng pha (quét bảng, sort, chờ transaction cũ) xem được trong `pg_stat_progress_create_index`.
::::
