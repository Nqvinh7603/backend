---
title: "Vì sao lệnh ALTER \"online\" vẫn làm tắc production, và bạn migrate schema an toàn thế nào?"
level: senior
access: pro
order: 250
subtopic: schema-patterns
tags: [ddl, migration, metadata-lock, zero-downtime]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, sql-view-vs-materialized-view, db-migration-during-rolling-deploy]
quiz:
  question: "Chạy `ALTER TABLE orders ADD COLUMN` (online) trong lúc một transaction báo cáo đang đọc `orders` 10 phút. Chuyện gì xảy ra?"
  options:
    - "Không sao, DDL online không cần khoá nên chạy song song bình thường"
    - "ALTER chờ khoá, và mọi truy vấn mới trên `orders` xếp hàng sau nó: bảng đứng"
    - "ALTER huỷ ngay transaction báo cáo để lấy khoá"
    - "Chỉ lệnh ghi bị chặn, các truy vấn đọc mới vẫn chạy bình thường"
  answer: 1
  why: "DDL online vẫn cần khoá độc quyền trong chốc lát, nên phải chờ transaction dài; trong lúc chờ, cả truy vấn đọc mới cũng xếp hàng sau nó. Phòng bằng `lock_timeout` ngắn và thử lại."
---

## Trả lời ngắn

DDL "online" vẫn cần **khoá độc quyền trong chốc lát**; nó **chờ transaction dài**, và **mọi truy vấn mới xếp hàng sau nó**: cả bảng đứng. Phòng bằng **`lock_timeout` ngắn + thử lại** và **expand/contract**.

```mermaid
flowchart TD
  L["Transaction dài<br/>đang đọc bảng"] --> A["ALTER chờ khoá<br/>độc quyền"]
  A --> Q["Truy vấn mới<br/>xếp hàng sau ALTER"]
  Q --> D["Cả bảng đứng"]
  A -->|"lock_timeout ngắn"| R["Huỷ, thử lại sau"]
```

**3 ý phải nói:**

1. DDL online vẫn cần **khoá ngắn** (metadata lock ở MySQL, `ACCESS EXCLUSIVE` ở PostgreSQL); **chờ khoá** làm cả bảng đứng.
2. Đặt **`lock_timeout` ngắn + thử lại**, tìm **transaction dài** trước khi chạy.
3. Viết lại bảng: **gh-ost** hoặc **expand/contract**; backfill theo batch, dừng khi lag cao.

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

## Câu hỏi nối tiếp

- **Flyway/Liquibase chạy khi nhiều instance cùng khởi động?** Dùng lock của tool, và tách bước migrate khỏi deploy app.
- **DDL lớn ảnh hưởng replica thế nào?** Sinh lag; backfill phải chia batch và tự dừng khi lag vượt ngưỡng.
- **Bẫy:** "`ALGORITHM=INPLACE` / online nghĩa là không có khoá nào." Vẫn có khoá ngắn ở đầu và cuối.
