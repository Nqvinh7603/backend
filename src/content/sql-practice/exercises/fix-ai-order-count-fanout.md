---
order: 9
difficulty: medium
minutes: 10
access: free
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
---
