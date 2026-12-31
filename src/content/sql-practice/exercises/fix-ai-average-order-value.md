---
order: 43
difficulty: medium
minutes: 10
access: pro
kind: fix
orderMatters: false
tables: [orders, order_items]
title:
  vi: "Sửa SQL của AI: giá trị đơn trung bình thấp bất thường"
  en: "Fix the AI's SQL: a suspiciously low average order value"
prompt:
  vi: |
    Báo cáo tháng cần số đơn `paid` và giá trị trung bình của **một đơn**.

    **Yêu cầu**

    Truy vấn của AI bên dưới sai cả hai cột: số đơn nhiều gần gấp đôi, còn giá trị trung bình chỉ khoảng một nửa; sửa lại. Làm tròn 2 chữ số.

    **Đầu ra**

    - Cột: `month` (dạng `2026-08`), `orders`, `avg_order`.
  en: |
    The monthly report needs the number of `paid` orders and the average value of **one order**.

    **Task**

    The AI's query below gets both columns wrong: almost twice as many orders, and an average around half of what it should be; fix it. Round to 2 decimals.

    **Output**

    - Columns: `month` (as `2026-08`), `orders`, `avg_order`.
hints:
  - vi: "Sau `JOIN order_items`, một dòng là một món hàng, không phải một đơn."
    en: "After `JOIN order_items`, one row is one line item, not one order."
  - vi: "`AVG` chia cho số dòng. Ở đây cần tổng tiền chia cho số đơn: `SUM(…) / COUNT(DISTINCT o.id)`."
    en: "`AVG` divides by the number of rows. Here you need the total divided by the number of orders: `SUM(…) / COUNT(DISTINCT o.id)`."
buggy: |
  -- AI: "paid orders and average order value per month"
  SELECT to_char(o.created_at, 'YYYY-MM') AS month,
         COUNT(*) AS orders,
         ROUND(AVG(i.quantity * i.unit_price), 2) AS avg_order
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  WHERE o.status = 'paid'
  GROUP BY month;
solution: |
  SELECT to_char(o.created_at, 'YYYY-MM') AS month,
         COUNT(DISTINCT o.id) AS orders,
         ROUND(SUM(i.quantity * i.unit_price) / COUNT(DISTINCT o.id), 2) AS avg_order
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  WHERE o.status = 'paid'
  GROUP BY month;
explain:
  vi: |
    Trước mỗi `AVG` hay `COUNT(*)`, tự hỏi: một dòng lúc này là cái gì? Join làm đổi câu trả lời mà không báo lỗi. Muốn dễ đọc hơn thì cộng tiền từng đơn trong một CTE trước, rồi `AVG` và `COUNT(*)` trên CTE đó đều đúng.
  en: |
    Before every `AVG` or `COUNT(*)`, ask what one row is at that point. A join changes the answer without any error. For a more readable version, add up each order in a CTE first; `AVG` and `COUNT(*)` over that CTE are then both right.
mistakes:
  - sql: "@buggy"
    why:
      vi: "Tháng 8 ra 31 đơn, trung bình 570.55, trong khi chỉ có 14 đơn, trung bình 1263.35. Mỗi món hàng đang bị coi là một đơn."
      en: "August shows 31 orders averaging 570.55, but there are 14 orders averaging 1263.35. Every line item is being treated as an order."
  - sql: |
      SELECT to_char(o.created_at, 'YYYY-MM') AS month,
             COUNT(DISTINCT o.id) AS orders,
             ROUND(AVG(i.quantity * i.unit_price), 2) AS avg_order
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      WHERE o.status = 'paid'
      GROUP BY month;
    why:
      vi: "Số đơn đã đúng, nhưng tháng 8 vẫn ra 570.55. `AVG` chia cho số món hàng (31), không phải số đơn (14)."
      en: "The order count is right now, but August is still 570.55. `AVG` divides by the number of line items (31), not orders (14)."
  - sql: |
      SELECT to_char(o.created_at, 'YYYY-MM') AS month,
             COUNT(DISTINCT o.id) AS orders,
             ROUND(SUM(i.unit_price) / COUNT(DISTINCT o.id), 2) AS avg_order
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      WHERE o.status = 'paid'
      GROUP BY month;
    why:
      vi: "Tháng 8 ra 520.06 thay vì 1263.35. Quên nhân `quantity`: mua 3 cái mới được tính tiền một cái."
      en: "August gives 520.06 instead of 1263.35. `quantity` is missing: 3 units are charged as one."
---
