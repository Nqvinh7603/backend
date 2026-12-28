---
order: -13
difficulty: easy
minutes: 8
access: free
kind: write
orderMatters: false
tables: [orders]
title:
  vi: Đếm đơn theo trạng thái
  en: Count orders by status
prompt:
  vi: |
    Trang quản trị cần biết mỗi trạng thái có bao nhiêu đơn, và bao nhiêu đơn trong đó dùng mã giảm giá.

    Đơn không dùng mã thì `coupon_code` là NULL.

    **Yêu cầu**

    Với mỗi `status` trong bảng `orders`, đếm tổng số đơn và số đơn có mã giảm giá.

    **Đầu ra**

    - Cột: `status`, `order_count` (tổng số đơn), `coupon_count` (số đơn có mã).
  en: |
    The admin page needs to know how many orders there are in each status, and how many of those used a coupon.

    An order without a coupon has NULL in `coupon_code`.

    **Task**

    For each `status` in `orders`, count all orders and the orders with a coupon.

    **Output**

    - Columns: `status`, `order_count` (all orders), `coupon_count` (orders with a coupon).
hints:
  - vi: "Mỗi trạng thái một dòng kết quả, vậy gom nhóm theo `status`."
    en: "One result row per status, so group by `status`."
  - vi: "`COUNT(*)` đếm mọi dòng của nhóm. `COUNT(tên_cột)` chỉ đếm dòng mà cột đó không NULL."
    en: "`COUNT(*)` counts every row in the group. `COUNT(column)` counts only the rows where that column is not NULL."
  - vi: "`SELECT status, COUNT(*) AS order_count, COUNT(coupon_code) AS … FROM orders GROUP BY status`"
    en: "`SELECT status, COUNT(*) AS order_count, COUNT(coupon_code) AS … FROM orders GROUP BY status`"
solution: |
  SELECT status, COUNT(*) AS order_count, COUNT(coupon_code) AS coupon_count
  FROM orders
  GROUP BY status;
explain:
  vi: |
    Hai phép đếm chạy trên cùng một nhóm dòng nhưng trả lời hai câu hỏi. `COUNT(*)` hỏi "nhóm có mấy dòng". `COUNT(coupon_code)` hỏi "mấy dòng có giá trị ở cột này". Nhờ vậy một câu SQL là đủ, không phải lọc rồi đếm hai lần.
  en: |
    The two counts run over the same group of rows but answer different questions. `COUNT(*)` asks how many rows the group has. `COUNT(coupon_code)` asks how many rows have a value in that column. One query is enough; there is no need to filter and count twice.
mistakes:
  - sql: |
      SELECT status, COUNT(*) AS order_count, COUNT(*) AS coupon_count
      FROM orders
      GROUP BY status;
    why:
      vi: "Hai cột đếm giống hệt nhau. `COUNT(*)` tính cả đơn không có mã; đếm riêng đơn có mã bằng `COUNT(coupon_code)`."
      en: "The two counts are identical. `COUNT(*)` includes orders without a coupon; count the ones with a coupon using `COUNT(coupon_code)`."
  - sql: |
      SELECT status, COUNT(*) AS order_count, COUNT(coupon_code) AS coupon_count
      FROM orders
      WHERE coupon_code IS NOT NULL
      GROUP BY status;
    why:
      vi: "`order_count` bị nhỏ đi vì `WHERE` đã bỏ các đơn không có mã trước khi đếm. Bỏ `WHERE`, để `COUNT(coupon_code)` tự bỏ qua NULL."
      en: "`order_count` is too small because `WHERE` removed the orders without a coupon before counting. Drop `WHERE` and let `COUNT(coupon_code)` skip the NULLs."
  - sql: |
      SELECT status, COUNT(*) AS order_count, COUNT(DISTINCT coupon_code) AS coupon_count
      FROM orders
      GROUP BY status;
    why:
      vi: "`DISTINCT` đếm số **mã** khác nhau. Hai đơn dùng chung một mã chỉ được tính một lần, còn đề hỏi số **đơn**."
      en: "`DISTINCT` counts different **coupons**. Two orders with the same coupon count once, but the task asks for the number of **orders**."
---
