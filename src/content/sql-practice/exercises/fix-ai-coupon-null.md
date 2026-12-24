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
mistakes:
  - sql: "@buggy"
    why:
      vi: "Chỉ đếm được đơn dùng `FREESHIP`, nên `paid` ra 5 thay vì 41. So sánh với NULL, bằng `<>` hay `=`, đều ra UNKNOWN, và `WHERE` bỏ các đơn không có mã."
      en: "Only `FREESHIP` orders are counted, so `paid` is 5 instead of 41. Comparing with NULL, by `<>` or `=`, gives UNKNOWN, and `WHERE` drops the orders with no coupon."
  - sql: |
      SELECT status, COUNT(*) AS orders
      FROM orders
      WHERE coupon_code IS NULL
      GROUP BY status;
    why:
      vi: "`paid` ra 36 thay vì 41, vì các đơn dùng `FREESHIP` bị bỏ. `IS NULL` chỉ giữ đơn không có mã nào, còn đề cần mọi đơn không dùng `SALE10`."
      en: "`paid` is 36 instead of 41, because `FREESHIP` orders are left out. `IS NULL` keeps only orders with no coupon at all, while the task wants every order without `SALE10`."
  - sql: |
      SELECT status, COUNT(*) FILTER (WHERE coupon_code IS DISTINCT FROM 'SALE10') AS orders
      FROM orders
      GROUP BY status;
    why:
      vi: "Thừa dòng `refunded` với 0 đơn, vì cả 7 đơn `refunded` đều dùng `SALE10`. Điều kiện đặt trong phép đếm vẫn giữ nhóm rỗng; lọc trước `GROUP BY` thì không còn nhóm đó."
      en: "There is an extra `refunded` row with 0 orders, because all 7 `refunded` orders used `SALE10`. A condition inside the count keeps empty groups; filtering before `GROUP BY` does not."
  - sql: |
      SELECT status, COUNT(*) AS orders
      FROM orders
      WHERE coupon_code <> 'SALE10' AND coupon_code IS NULL
      GROUP BY status;
    why:
      vi: "Ra 0 dòng vì `WHERE` không bao giờ đúng. Khi mã là NULL thì `<> 'SALE10'` ra UNKNOWN, nên nối nó với `IS NULL` bằng `AND` thì không dòng nào qua; so sánh `= NULL` cũng vậy."
      en: "0 rows, because `WHERE` is never true. When the coupon is NULL, `<> 'SALE10'` is UNKNOWN, so joining it to `IS NULL` with `AND` lets no row through; comparing with `= NULL` does the same."
---
