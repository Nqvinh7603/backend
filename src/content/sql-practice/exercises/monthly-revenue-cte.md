---
order: 15
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: true
tables: [orders, order_items]
title:
  vi: Doanh thu theo tháng và mức tăng so với tháng trước
  en: Monthly revenue and change from the previous month
prompt:
  vi: |
    Ban giám đốc xem doanh thu theo tháng và mức tăng giảm so với tháng trước.

    **Yêu cầu**

    Tính doanh thu (`quantity * unit_price`) của các đơn **đã thanh toán** theo tháng (UTC) và chênh lệch so với tháng trước (tháng đầu là NULL).

    **Đầu ra**

    - Cột: `month` (chuỗi `YYYY-MM`), `revenue`, `change`.
    - Thứ tự: `month` tăng dần; thứ tự dòng được chấm.
  en: |
    Management reviews revenue per month and the change from the previous month.

    **Task**

    Compute the revenue (`quantity * unit_price`) of **paid** orders per month (UTC) and the change from the previous month (NULL for the first month).

    **Output**

    - Columns: `month` (text `YYYY-MM`), `revenue`, `change`.
    - Order: `month` ascending; row order is graded.
hints:
  - vi: "Bước 1 trong một CTE: gộp doanh thu theo `to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM')`."
    en: "Step 1 in a CTE: sum revenue by `to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM')`."
  - vi: "Bước 2: `revenue - LAG(revenue) OVER (ORDER BY month)`."
    en: "Step 2: `revenue - LAG(revenue) OVER (ORDER BY month)`."
solution: |
  WITH monthly AS (
    SELECT to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
           SUM(i.quantity * i.unit_price) AS revenue
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE o.status = 'paid'
    GROUP BY 1
  )
  SELECT month, revenue, revenue - LAG(revenue) OVER (ORDER BY month) AS change
  FROM monthly
  ORDER BY month;
explain:
  vi: |
    CTE tách bài thành hai bước dễ đọc; từ PostgreSQL 12 CTE không còn là "hàng rào tối ưu" nếu chỉ dùng một lần. Tháng không có đơn sẽ không có dòng: muốn đủ tháng thì join với `generate_series` các tháng.
  en: |
    The CTE splits the problem into two readable steps; since PostgreSQL 12 a CTE used once is no longer an optimisation fence. A month with no orders has no row: to show every month, join against a `generate_series` of months.
---
