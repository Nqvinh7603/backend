---
status: hidden
title: "Vì sao lệnh ALTER \"online\" vẫn làm tắc production, và bạn migrate schema an toàn thế nào?"
level: senior
access: pro
order: 250
subtopic: schema-patterns
tier: extended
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
  wrong:
    - "DDL online vẫn cần khoá độc quyền trong chốc lát, và phải chờ transaction đang đọc bảng kết thúc mới lấy được."
    - "DB không huỷ transaction đang chạy để nhường khoá; lệnh ALTER là bên phải chờ."
    - "Khoá ALTER đang chờ là khoá độc quyền, nên cả truy vấn đọc mới cũng phải xếp hàng sau nó."
---

## Trả lời ngắn

DDL online vẫn cần khoá độc quyền trong chốc lát. Gặp transaction dài thì nó phải chờ, và mọi truy vấn mới xếp hàng sau nó. Đặt `lock_timeout` ngắn rồi thử lại.

```mermaid
flowchart TD
  L["Transaction dài<br/>đang đọc bảng"] --> A["ALTER chờ khoá<br/>độc quyền"]
  A --> Q["Truy vấn mới<br/>xếp hàng sau ALTER"]
  Q --> D["Cả bảng đứng"]
  A -->|"lock_timeout ngắn"| R["Huỷ, thử lại sau"]
```

**3 ý phải nói:**

1. Online vẫn có khoá ngắn.
2. `lock_timeout` ngắn, thử lại.
3. Đổi lớn: expand/contract.

## 1. `ALTER` chờ khoá làm cả bảng `orders` đứng

9:00, một báo cáo mở transaction và đọc `orders` trong 10 phút. 9:02, migration chạy `ALTER TABLE orders ADD COLUMN`, cần khoá độc quyền nên phải chờ báo cáo xong. Từ lúc đó mọi `SELECT`, `INSERT` mới vào `orders` đều xếp sau `ALTER`. Connection pool cạn dần và API timeout, dù bản thân lệnh `ALTER` chạy rất nhanh.

## 2. Đặt `lock_timeout` trước khi chạy DDL

Không lấy được khoá trong 3 giây thì lệnh tự huỷ, hàng đợi được giải phóng và bạn thử lại sau.

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);  -- không chạy được trong transaction
-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

Trước khi chạy, tìm transaction dài trong `pg_stat_activity` hoặc `information_schema.innodb_trx`. Nếu `CREATE INDEX CONCURRENTLY` lỗi giữa chừng, nó để lại index `INVALID`, phải drop rồi tạo lại.

## 3. Đổi kiểu cột bằng expand/contract

Thêm cột nullable gần như tức thì, còn đổi kiểu cột thường phải viết lại cả bảng. Với bảng lớn, hãy chia thành các bước mà code cũ vẫn chạy được:

1. Thêm cột mới, ghi vào cả hai cột.
2. Chép dữ liệu cũ theo lô.
3. Chuyển sang đọc cột mới, rồi bỏ cột cũ.

MySQL có thể dùng gh-ost. Chi tiết ở câu [đổi schema không downtime khi rolling deploy](https://steelreed.com/interview/devops/db-migration-during-rolling-deploy/).

## Câu hỏi nối tiếp

- **DDL lớn ảnh hưởng replica thế nào?** Gây trễ; chép dữ liệu theo lô và dừng khi trễ vượt ngưỡng.
- **Thêm FK hay `CHECK` vào bảng lớn (PostgreSQL)?** `ADD CONSTRAINT ... NOT VALID` rồi `VALIDATE CONSTRAINT`: bước quét dữ liệu cũ không chặn đọc ghi.
- **Bẫy:** Thấy chữ "online" rồi chạy giữa giờ cao điểm mà không đặt timeout. Khoá ngắn ở đầu và cuối lệnh vẫn đủ làm nghẽn bảng.
