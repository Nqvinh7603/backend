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

Xoá một dòng bảng **cha** mà foreign key ở bảng **con** không có index: Oracle **khoá cả bảng con**. Lệnh ghi bảng con phải xếp hàng. Sửa: **đánh index foreign key**.

```mermaid
flowchart LR
  A["A: chèn một đơn<br/>chưa commit"] --> B["B: xoá khách 5<br/>cần khoá cả orders, chờ A"] --> C["C, D, E: ghi orders<br/>xếp hàng sau B"]
```

**3 ý phải nói:**

1. Thiếu index thì khoá cả bảng con.
2. Chỉ khi xoá cha hoặc đổi khoá cha.
3. Oracle không tự tạo index này.

## 1. Vì sao phải khoá cả bảng?

Trước khi xoá khách 5, Oracle phải chắc không ai đang thêm đơn cho khách 5. Có index thì chỉ cần nhìn chỗ của khách 5. Không có thì đành giữ cả bảng, và quét hết bảng để kiểm tra.

Sửa khoá chính của cha, hay `MERGE` vào bảng cha, cũng gặp chuyện này.

## 2. Tìm ra trên production thế nào?

Nhiều session cùng chờ **`enq: TM - contention`**. Rồi tìm foreign key chưa có index:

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

## 3. Khi nào bỏ qua được?

Khi khoá bảng cha không bao giờ bị xoá hay sửa, như bảng tỉnh thành. Còn lại cứ đánh index.

`@JoinColumn` của JPA chỉ tạo foreign key, không tạo index.

## Câu hỏi nối tiếp

- **Khoá giữ tới lúc nào?** Chỉ trong câu xoá. Nhưng muốn lấy được thì phải chờ mọi transaction đang ghi bảng con.
- **PostgreSQL, MySQL có bị không?** PostgreSQL không khoá cả bảng, nhưng vẫn quét hết mỗi lần xoá cha. MySQL tự tạo index.
- **Bẫy:** "Có foreign key là có index." Oracle chỉ tự tạo index cho `PRIMARY KEY` và `UNIQUE`.
