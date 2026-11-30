---
title: "Vì sao lệnh ALTER \"online\" vẫn làm tắc production, và bạn migrate schema an toàn thế nào?"
level: senior
access: pro
order: 250
subtopic: schema-patterns
tags: [ddl, migration, metadata-lock, zero-downtime]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, sql-view-vs-materialized-view, db-migration-during-rolling-deploy]
---

## Trả lời ngắn

Kể cả DDL "online" vẫn cần **khoá độc quyền trong chốc lát**: exclusive metadata lock ở MySQL, `ACCESS EXCLUSIVE` ở PostgreSQL. Nó phải **chờ mọi transaction dài** đang chạm bảng, và trong lúc chờ, **mọi truy vấn mới xếp hàng sau nó**: cả bảng đứng. Phòng bằng **`lock_timeout` ngắn kèm thử lại**, kiểm tra transaction dài trước khi chạy, và tách thay đổi lớn theo **expand/contract**.

## 1. Chuỗi tắc nghẽn xảy ra thế nào?

1. Một transaction báo cáo đọc `orders` 10 phút (giữ shared lock).
2. `ALTER TABLE orders ...` chờ exclusive lock.
3. Mọi `SELECT`/`INSERT` mới **xếp sau ALTER**: pool cạn, API timeout.

## 2. Chạy an toàn thế nào?

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;                 -- chỉ đổi metadata
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);

-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

Trước khi chạy: `pg_stat_activity` / `information_schema.innodb_trx` tìm transaction dài; `SHOW PROCESSLIST` tìm "Waiting for table metadata lock".

## 3. Thao tác nào nhẹ, thao tác nào nặng?

| Loại | Ví dụ | Cách làm |
|---|---|---|
| Gần như tức thì | Thêm cột nullable hoặc default hằng (`INSTANT` MySQL 8, PG 11+), đổi default | Chạy thẳng, có `lock_timeout` |
| Viết lại bảng | Đổi kiểu cột, thêm cột có default không hằng (ví dụ `random()`), `VACUUM FULL` | gh-ost/pt-online-schema-change, hoặc expand/contract |
| Index, constraint (PG) | `CREATE INDEX`, `ADD CONSTRAINT` | `CONCURRENTLY`; `NOT VALID` rồi `VALIDATE CONSTRAINT` |

## 4. Expand/contract là gì?

Đổi tên/kiểu cột qua nhiều bước nhỏ, **mỗi bước tương thích ngược**: thêm cột mới, ghi cả hai, backfill theo batch (theo dõi replica lag), đọc cột mới, rồi mới bỏ cột cũ. Chi tiết ở câu [đổi schema không downtime khi rolling deploy](/interview/devops/db-migration-during-rolling-deploy/).

## Tóm tắt

- DDL online vẫn cần khoá ngắn; chờ khoá làm cả bảng đứng.
- `lock_timeout` ngắn + thử lại.
- Tìm transaction dài trước khi chạy.
- Viết lại bảng: gh-ost hoặc expand/contract.
- Backfill theo batch, dừng khi lag cao.

## Câu hỏi nối tiếp

- **Flyway/Liquibase chạy khi nhiều instance cùng khởi động?** Dùng lock của tool, và tách bước migrate khỏi deploy app.
- **DDL lớn ảnh hưởng replica thế nào?** Sinh lag; backfill phải chia batch và tự dừng khi lag vượt ngưỡng.
- **Bẫy:** "`ALGORITHM=INPLACE` / online nghĩa là không có khoá nào." Vẫn có khoá ngắn ở đầu và cuối.
