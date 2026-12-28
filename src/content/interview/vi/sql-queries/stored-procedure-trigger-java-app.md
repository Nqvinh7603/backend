---
title: "Stored procedure có tham số và trigger ghi bảng audit: khi nào nên dùng trong một app Java?"
level: mid
access: pro
order: 170
subtopic: sql-basics
tier: extended
tags: [sql, stored-procedure, trigger, audit, jdbc]
posts: [quy-trinh-data-modeling-va-table-template]
related: [audit-columns-soft-delete-triggers, database-constraints-vs-app-validation, sql-view-vs-materialized-view]
quiz:
  question: "Team muốn mọi lần đổi giá sản phẩm đều có một dòng audit, kể cả khi DBA sửa tay bằng SQL. Đặt việc ghi audit ở đâu?"
  options:
    - "Trong service Java, ngay sau `productRepository.save()`"
    - "Trong một stored procedure mà app Java nhớ gọi sau mỗi lần sửa"
    - "Trong một trigger `AFTER UPDATE` trên bảng `product`"
    - "Trong một job chạy mỗi đêm so sánh bảng với bản sao hôm qua"
  answer: 2
  why: "Chỉ trigger chạy với mọi câu UPDATE, dù đến từ app, script hay DBA. Code Java và procedure chỉ chạy khi có người gọi; job ban đêm mất các lần đổi giá trung gian."
  wrong:
    - "DBA sửa tay bằng SQL không đi qua service Java, nên lần đổi giá đó không có dòng audit."
    - "Procedure chỉ chạy khi có người gọi. Một câu UPDATE gõ tay, hay một lần app quên gọi, là mất audit."
    - "Job chỉ thấy chênh lệch cuối ngày: giá đổi hai lần trong ngày thì mất lần ở giữa, cũng không biết ai sửa lúc nào."
---

## Trả lời ngắn

Stored procedure là code nằm trong database, gọi bằng tên kèm tham số. Trigger tự chạy khi bảng bị ghi. Chỉ dùng hai thứ này khi quy tắc phải đúng với mọi client.

| | Hợp | Tránh |
|---|---|---|
| Procedure | xử lý hàng loạt, giảm round trip | luật nghiệp vụ hay đổi |
| Trigger | audit, `updated_at` | gọi hệ thống ngoài, logic dây chuyền |

**3 ý phải nói:**

1. Luật nghiệp vụ ở Java, dễ test.
2. Trigger bắt cả lệnh sửa tay.
3. Code DB nằm trong migration.

## 1. Trigger ghi audit cho cả lệnh UPDATE gõ tay

DBA mở `psql` và gõ `UPDATE product SET price = 90000 WHERE id = 7`. Lệnh này không đi qua service Java, nên code ghi audit đặt trong service không chạy. Trigger gắn vào chính bảng `product` thì vẫn chạy:

```sql
CREATE TABLE price_audit (product_id bigint, old_price numeric, new_price numeric,
                          changed_at timestamptz DEFAULT now());

CREATE FUNCTION log_price() RETURNS trigger AS $$
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price THEN   -- <> bỏ sót NULL
    INSERT INTO price_audit(product_id, old_price, new_price) VALUES (OLD.id, OLD.price, NEW.price);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_price AFTER UPDATE ON product FOR EACH ROW EXECUTE FUNCTION log_price();
```

## 2. Gọi stored procedure từ Java trên PostgreSQL

JDBC có `CallableStatement` với cú pháp `{call archive_orders(?)}`, Spring bọc lại thành `SimpleJdbcCall`. Driver PostgreSQL mặc định đổi `{call ...}` thành `SELECT`, nên gọi procedure sẽ báo lỗi. Viết thẳng `CALL archive_orders(?)`, hoặc đặt `escapeSyntaxCallMode=callIfNoReturn` trong JDBC URL.

## 3. Luật nghiệp vụ nên nằm ở Java

Code trong database không chạy được bằng unit test Java thuần, và debugger Java không bước vào PL/pgSQL. Người đọc service cũng không thấy một câu `UPDATE` còn ghi thêm bảng khác.

Khi tải tăng, thêm instance app dễ hơn thêm CPU cho database. Đổi hãng thì phải viết lại, vì PL/pgSQL và T-SQL khác cú pháp.

## Câu hỏi nối tiếp

- **Trigger chạy trong transaction nào?** Cùng transaction với câu `UPDATE`: rollback thì dòng audit cũng mất.
- **Version code DB thế nào?** Đặt `CREATE OR REPLACE` trong migration Flyway, review như code Java.
- **Bẫy:** Chuyển một câu SQL đơn lẻ thành procedure để chạy nhanh hơn thường không được gì, vì câu SQL gửi qua JDBC cũng được cache plan. Procedure có lợi khi nó bớt được nhiều round trip.
