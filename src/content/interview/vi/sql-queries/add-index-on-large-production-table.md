---
title: "Bạn quyết định và thêm một index (kể cả unique) lên bảng 200 triệu dòng đang chạy production thế nào?"
level: senior
access: pro
order: 370
tags: [index, production, migration]
posts: [explain-analyze-postgres-thuc-hanh, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, sql-find-delete-duplicate-rows, slow-query-investigation-sql]
---

## Trả lời ngắn

Quyết định dựa trên bằng chứng: query nào chậm, tần suất bao nhiêu, plan trước và sau trên bản sao dữ liệu thật, và chi phí ghi thêm. Khi tạo, dùng cách không khoá ghi: `CREATE INDEX CONCURRENTLY` ở PostgreSQL, `ALGORITHM=INPLACE, LOCK=NONE` hoặc gh-ost/pt-osc ở MySQL, chạy ngoài giờ cao điểm, theo dõi replication lag và có kế hoạch dọn dẹp nếu thất bại.

## Giải thích sâu

**Quyết định:**

1. Lấy query từ `pg_stat_statements` / slow query log, xếp theo *tổng* thời gian (calls × mean), không chỉ query chậm nhất.
2. Thử index trên staging có dữ liệu cỡ thật (hoặc `hypopg` cho index giả định), so `EXPLAIN ANALYZE`.
3. Kiểm tra index có trùng/gộp được với index sẵn có không; cân nhắc tỉ lệ ghi của bảng.

**Thực thi trên PostgreSQL:**

```sql
SET lock_timeout = '5s';
CREATE UNIQUE INDEX CONCURRENTLY uq_payment_ref ON payment (provider_ref);
-- Thất bại giữa chừng → index INVALID, phải dọn:
-- DROP INDEX CONCURRENTLY uq_payment_ref;
```

`CONCURRENTLY` quét bảng hai lần, chờ mọi transaction cũ kết thúc (một transaction treo cả ngày sẽ chặn nó), không chạy được trong transaction block — nên tách khỏi Flyway migration thường hoặc đánh dấu non-transactional. Với **unique**, dọn dữ liệu trùng trước; nếu có trùng mới lọt vào trong lúc build, index thành INVALID.

**MySQL 8:** online DDL cho phép ghi đồng thời, nhưng vẫn cần metadata lock ngắn ở đầu và cuối — một query dài đang giữ MDL sẽ làm mọi query sau xếp hàng. Trên replica, DDL chạy tuần tự nên gây lag; gh-ost tránh được bằng cách copy bảng theo binlog.

**Theo dõi:** I/O, CPU, replication lag, `pg_stat_progress_create_index`. Sau khi tạo, xác nhận plan dùng index và theo dõi latency ghi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói `lock_timeout` và chuyện transaction dài chặn DDL là dấu hiệu từng làm thật.
- Hỏi tiếp: "Xoá index thừa thế nào?" → `DROP INDEX CONCURRENTLY`; MySQL 8 có invisible index để thử trước khi xoá.
- Luôn có kế hoạch rollback và người trực khi chạy.
- **Hiểu lầm thường gặp:** "`CONCURRENTLY` là không có rủi ro" — nó chậm hơn, tốn I/O, có thể để lại index INVALID và vẫn bị chặn bởi transaction dài.
