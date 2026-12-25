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

DDL "online" vẫn cần **khoá độc quyền trong chốc lát**; nó **chờ transaction dài**, và **mọi truy vấn mới xếp hàng sau nó**: cả bảng đứng. Phòng bằng **`lock_timeout` ngắn + thử lại**.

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

## 1. Chuỗi tắc nghẽn xảy ra thế nào?

Giống xe tải chờ quay đầu giữa ngõ: nó chỉ cần vài giây, nhưng trong lúc chờ xe phía trước đi, mọi xe sau đều kẹt.
1. Một transaction báo cáo đọc `orders` 10 phút.
2. `ALTER TABLE orders ...` chờ khoá độc quyền.
3. Mọi `SELECT`/`INSERT` mới **xếp sau ALTER**: hết connection, API timeout.

## 2. Chạy an toàn thế nào?

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);  -- không chạy được trong transaction
-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

- Trước khi chạy, tìm transaction dài (`pg_stat_activity`, `information_schema.innodb_trx`).
- `CREATE INDEX CONCURRENTLY` lỗi giữa chừng để lại index `INVALID`: drop rồi tạo lại.
- Thêm cột nullable gần như tức thì; **đổi kiểu cột** thì viết lại cả bảng: dùng gh-ost (MySQL) hoặc expand/contract.

## 3. Expand/contract là gì?

Đổi tên hay kiểu cột qua nhiều bước nhỏ, **mỗi bước tương thích ngược**: thêm cột mới, ghi cả hai, chép dữ liệu cũ theo lô, chuyển sang đọc cột mới, cuối cùng bỏ cột cũ. Chi tiết ở câu [đổi schema không downtime khi rolling deploy](https://steelreed.com/interview/devops/db-migration-during-rolling-deploy/).

## Câu hỏi nối tiếp

- **Flyway chạy khi nhiều instance cùng khởi động?** Tool có khoá riêng; tốt hơn là tách bước migrate khỏi deploy app.
- **DDL lớn ảnh hưởng replica thế nào?** Gây trễ; chép dữ liệu theo lô và dừng khi trễ vượt ngưỡng.
- **Thêm FK hay `CHECK` vào bảng lớn (PostgreSQL)?** `ADD CONSTRAINT ... NOT VALID` rồi `VALIDATE CONSTRAINT`: bước quét dữ liệu cũ không chặn đọc ghi.
- **Bẫy:** "Online nghĩa là không có khoá nào." Vẫn có khoá ngắn ở đầu và cuối.
