---
title: "Xoá một khách hàng mà cả bảng đơn đứng im: thiếu index trên foreign key gây ra gì?"
level: senior
access: pro
order: 780
subtopic: oracle
tags: [oracle, index, locking, foreign-key]
posts: [transaction-gay-hai-va-cach-tim, index-ben-trong-b-tree-clustered-heap]
related: [foreign-keys-and-relationship-tables, database-deadlock-prevention, add-index-on-large-production-table]
quiz:
  question: "`orders.customer_id` là foreign key, không có index. A chèn một đơn, chưa commit. B xoá một khách khác, không có đơn nào. Điều gì xảy ra trong Oracle?"
  options:
    - "B chạy ngay, vì hai bên đụng hai khách khác nhau"
    - "B chờ A, và lệnh ghi vào `orders` đến sau cũng xếp hàng theo B"
    - "B nhận lỗi ORA-02292 ngay"
    - "A bị huỷ vì deadlock"
  answer: 1
  why: "Thiếu index, Oracle phải khoá cả bảng `orders` khi xoá khách. A đang ghi bảng đó nên B phải chờ, và ai ghi `orders` sau B thì xếp hàng sau B."
  wrong:
    - "Đúng khi `customer_id` có index. Thiếu index thì B cần khoá cả bảng con, không phải vài dòng."
    - "ORA-02292 là khi khách còn đơn. Khách này không có đơn nào."
    - "A không chờ gì của B, nên không có vòng chờ."
---

## Trả lời ngắn

Xoá một dòng ở bảng cha mà foreign key ở bảng con không có index thì Oracle khoá cả bảng con. Cách sửa là đánh index cho foreign key.

```mermaid
flowchart TD
  A["A: chèn một đơn<br/>chưa commit"] --> B["B: xoá khách 5<br/>cần khoá cả orders, chờ A"] --> C["C, D, E: ghi orders<br/>xếp hàng sau B"]
```

**3 ý phải nói:**

1. Thiếu index thì khoá cả bảng con.
2. Chỉ khi xoá cha hoặc đổi khoá cha.
3. Oracle không tự tạo index này.

## 1. Oracle khoá cả bảng `orders` khi xoá một khách

`DELETE FROM customer WHERE id = 5` chỉ xoá một dòng, nhưng Oracle phải chắc rằng không ai đang thêm đơn cho khách 5. Nếu `orders.customer_id` có index, nó kiểm đúng chỗ của khách 5 trong index. Nếu không, nó khoá cả bảng `orders` rồi quét hết để tìm.

Một transaction đang chèn đơn mà chưa commit cũng đủ làm lệnh xoá phải chờ. Mọi lệnh ghi `orders` đến sau lại xếp hàng sau lệnh xoá. Sửa khoá chính của bảng cha hay `MERGE` vào bảng cha cũng lấy khoá này.

## 2. Dấu hiệu `enq: TM - contention` và câu tìm index thiếu

Trên production, nhiều session cùng chờ `enq: TM - contention`. Câu này liệt kê các foreign key chưa có index:

```sql
SELECT c.table_name, cc.column_name, c.constraint_name
FROM user_constraints c
JOIN user_cons_columns cc ON cc.constraint_name = c.constraint_name
WHERE c.constraint_type = 'R'
  AND NOT EXISTS (
    SELECT 1 FROM user_ind_columns i
    WHERE i.table_name = cc.table_name
      AND i.column_name = cc.column_name
      AND i.column_position = cc.position);
```

Tạo index lúc app đang chạy thì thêm `ONLINE` (cần bản Enterprise). Bản khác thì chọn giờ vắng.

## 3. Bảng cha không bao giờ bị xoá thì bỏ qua được

Bảng tỉnh thành là ví dụ: khoá của nó không bị xoá hay sửa, nên `orders.province_id` không gây ra khoá này. Các foreign key còn lại nên có index. `@JoinColumn` của JPA chỉ tạo foreign key, bạn phải tự khai index trong migration.

## Câu hỏi nối tiếp

- **Khoá giữ tới lúc nào?** Chỉ trong câu xoá. Nhưng muốn lấy được thì phải chờ mọi transaction đang ghi bảng con.
- **PostgreSQL, MySQL có bị không?** PostgreSQL không khoá cả bảng, nhưng vẫn quét hết mỗi lần xoá cha. MySQL tự tạo index.
- **Bẫy:** Oracle chỉ tự tạo index cho `PRIMARY KEY` và `UNIQUE`. Tưởng foreign key cũng có sẵn thì tới lúc xoá khách trên production mới biết là thiếu.
