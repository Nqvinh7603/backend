---
order: 10
difficulty: easy
minutes: 6
access: free
kind: fix
orderMatters: false
tables: [orders]
title:
  vi: "Sửa SQL của AI: đơn không dùng mã SALE10"
  en: "Fix the AI's SQL: orders without the SALE10 coupon"
prompt:
  vi: |
    Đội marketing muốn biết bao nhiêu đơn **không** dùng mã `SALE10`, theo từng trạng thái.

    **Yêu cầu**

    Đơn không dùng mã nào (`coupon_code` là NULL) cũng tính. Truy vấn của AI bên dưới sai; sửa lại. Nó ra số quá nhỏ.

    **Đầu ra**

    - Cột: `status`, `orders`.
  en: |
    Marketing wants to know how many orders did **not** use the `SALE10` coupon, per status.

    **Task**

    Orders with no coupon at all (`coupon_code` is NULL) count too. The AI's query below is wrong; fix it. It returns numbers that are too small.

    **Output**

    - Columns: `status`, `orders`.
hints:
  - vi: "`NULL <> 'SALE10'` không phải TRUE mà là UNKNOWN, nên `WHERE` bỏ dòng đó."
    en: "`NULL <> 'SALE10'` is not TRUE but UNKNOWN, so `WHERE` drops the row."
  - vi: "`coupon_code IS DISTINCT FROM 'SALE10'` coi NULL là một giá trị bình thường."
    en: "`coupon_code IS DISTINCT FROM 'SALE10'` treats NULL as an ordinary value."
buggy: |
  -- AI: "orders that did not use SALE10, per status"
  SELECT status, COUNT(*) AS orders
  FROM orders
  WHERE coupon_code <> 'SALE10'
  GROUP BY status;
solution: |
  SELECT status, COUNT(*) AS orders
  FROM orders
  WHERE coupon_code IS DISTINCT FROM 'SALE10'
  GROUP BY status;
explain:
  vi: |
    SQL dùng logic ba trị: so sánh với NULL ra UNKNOWN, và `WHERE` chỉ giữ TRUE. `IS DISTINCT FROM` (hoặc `coupon_code IS NULL OR coupon_code <> 'SALE10'`) xử lý NULL như một giá trị.
  en: |
    SQL uses three-valued logic: any comparison with NULL is UNKNOWN, and `WHERE` keeps only TRUE. `IS DISTINCT FROM` (or `coupon_code IS NULL OR coupon_code <> 'SALE10'`) handles NULL as a value.
---
