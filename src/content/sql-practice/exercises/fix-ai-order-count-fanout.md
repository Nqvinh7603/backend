---
order: 9
difficulty: medium
minutes: 10
access: pro
kind: fix
orderMatters: false
tables: [orders, order_items]
title:
  vi: "Sửa SQL của AI: số đơn bị nhân lên"
  en: "Fix the AI's SQL: inflated order count"
prompt:
  vi: |
    Báo cáo khách hàng cần, với mỗi người dùng có đơn **đã thanh toán**, số đơn và tổng tiền.

    **Yêu cầu**

    Truy vấn của AI bên dưới sai; sửa lại. Tổng tiền đúng, nhưng số đơn sai.

    **Đầu ra**

    - Cột: `user_id`, `paid_orders`, `revenue`.
  en: |
    The customer report needs, for each user with **paid** orders, the number of orders and the total spent.

    **Task**

    The AI's query below is wrong; fix it. The total is right, the order count is wrong.

    **Output**

    - Columns: `user_id`, `paid_orders`, `revenue`.
hints:
  - vi: "Sau `JOIN order_items`, mỗi đơn lặp lại một lần cho mỗi dòng hàng (fan-out)."
    en: "After `JOIN order_items`, each order repeats once per line item (fan-out)."
  - vi: "Đếm giá trị khác nhau: `COUNT(DISTINCT o.id)`."
    en: "Count distinct values: `COUNT(DISTINCT o.id)`."
buggy: |
  -- AI: "paid orders and revenue per user"
  SELECT o.user_id,
         COUNT(o.id) AS paid_orders,
         SUM(i.quantity * i.unit_price) AS revenue
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  WHERE o.status = 'paid'
  GROUP BY o.user_id;
solution: |
  SELECT o.user_id,
         COUNT(DISTINCT o.id) AS paid_orders,
         SUM(i.quantity * i.unit_price) AS revenue
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  WHERE o.status = 'paid'
  GROUP BY o.user_id;
explain:
  vi: |
    Join một-nhiều nhân số dòng của bảng "một". Tổng của cột bên "nhiều" vẫn đúng, nhưng đếm hay cộng cột bên "một" thì bị nhân. Sửa bằng `COUNT(DISTINCT …)`, hoặc gộp `order_items` theo đơn trong một CTE trước rồi mới join.
  en: |
    A one-to-many join multiplies the rows of the "one" side. Sums over the "many" side stay right, but counting or summing "one"-side columns is inflated. Fix with `COUNT(DISTINCT …)`, or aggregate `order_items` per order in a CTE before joining.
mistakes:
  - sql: "@buggy"
    why:
      vi: "28 người có số đơn bị thổi lên, ví dụ người dùng 1 ra 3 thay vì 1. `JOIN order_items` lặp mỗi đơn theo số dòng hàng, và `COUNT(o.id)` đếm cả các dòng lặp."
      en: "28 users have an inflated count, e.g. user 1 shows 3 instead of 1. `JOIN order_items` repeats each order once per line item, and `COUNT(o.id)` counts the repeats."
  - sql: |
      SELECT o.user_id,
             COUNT(DISTINCT o.id) AS paid_orders,
             SUM(i.quantity * i.unit_price) AS revenue
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      WHERE o.status = 'paid'
      GROUP BY o.user_id, o.id;
    why:
      vi: "Ra 46 dòng thay vì 34: 12 người có hai đơn bị tách thành hai dòng. Có id của đơn trong `GROUP BY` thì mỗi nhóm là một đơn, không phải một người dùng."
      en: "46 rows instead of 34: the 12 users with two orders are split into two rows. With the order id in `GROUP BY`, each group is an order, not a user."
  - sql: |
      SELECT o.user_id,
             (SELECT COUNT(*) FROM orders x WHERE x.user_id = o.user_id) AS paid_orders,
             SUM(i.quantity * i.unit_price) AS revenue
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      WHERE o.status = 'paid'
      GROUP BY o.user_id;
    why:
      vi: "15 người bị đếm cả đơn không phải `paid`, ví dụ người dùng 5 ra 2 thay vì 1. Phép đếm riêng trên `orders` không thừa hưởng điều kiện `status` của truy vấn ngoài."
      en: "15 users also get orders that are not `paid`, e.g. user 5 shows 2 instead of 1. A separate count on `orders` does not inherit the outer query's `status` condition."
---
