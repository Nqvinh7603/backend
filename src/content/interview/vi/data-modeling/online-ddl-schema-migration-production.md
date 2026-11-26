---
title: "Vì sao lệnh ALTER \"online\" vẫn làm tắc production, và bạn migrate schema an toàn thế nào?"
level: senior
access: pro
order: 1210
tags: [ddl, migration, metadata-lock, zero-downtime]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, sql-view-vs-materialized-view]
---

## Trả lời ngắn

Kể cả DDL online vẫn cần exclusive metadata lock (MySQL) hoặc `ACCESS EXCLUSIVE` (PostgreSQL) trong chốc lát, và phải chờ mọi transaction dài đang chạm bảng. Trong lúc ALTER chờ khoá, mọi truy vấn mới xếp hàng sau nó, nên cả bảng đứng. Phòng bằng `lock_timeout`/`lock_wait_timeout` ngắn kèm thử lại, kiểm tra transaction dài trước khi chạy, và tách thay đổi lớn theo expand/contract.

## Giải thích sâu

### Chuỗi tắc nghẽn

1. Một transaction báo cáo đang đọc `orders` 10 phút (giữ shared lock).
2. `ALTER TABLE orders ...` chờ exclusive lock.
3. Mọi `SELECT`/`INSERT` mới phải xếp sau ALTER → pool cạn, API timeout.

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;           -- metadata only
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);
-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

### Phân loại thao tác

- Gần như tức thì: thêm cột nullable/default hằng (`INSTANT` MySQL 8, PG 11+), đổi default.
- Viết lại bảng: đổi kiểu cột, thêm cột `NOT NULL` không default (bản cũ), `VACUUM FULL`. Với bảng lớn dùng gh-ost/pt-online-schema-change (MySQL) hoặc làm theo expand/contract.
- PostgreSQL: index dùng `CONCURRENTLY`; constraint dùng `NOT VALID` rồi `VALIDATE CONSTRAINT` (khoá nhẹ hơn).

### Expand/contract (đổi tên/kiểu cột)

Thêm cột mới → code ghi cả hai → backfill theo batch (theo dõi replica lag) → code đọc cột mới → ngừng ghi cột cũ → bỏ cột cũ. Mỗi bước tương thích ngược để rolling deploy và rollback an toàn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trước khi chạy: `pg_stat_activity`/`information_schema.innodb_trx` tìm transaction dài, `SHOW PROCESSLIST` tìm "Waiting for table metadata lock".
- Migration tool (Flyway/Liquibase) chạy lúc khởi động nhiều instance: dùng lock của tool, tách bước migrate khỏi deploy app.
- Ý Senior: DDL lớn sinh lag replica; backfill phải chia batch và tự dừng khi lag vượt ngưỡng.
- **Hiểu lầm thường gặp:** `ALGORITHM=INPLACE`/online nghĩa là không có khoá nào.
