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
mistakes:
  - sql: |
      WITH monthly AS (
        SELECT to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
               SUM(i.quantity * i.unit_price) AS revenue
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        GROUP BY 1
      )
      SELECT month, revenue, revenue - LAG(revenue) OVER (ORDER BY month) AS change
      FROM monthly
      ORDER BY month;
    why:
      vi: "Tháng nào doanh thu cũng bị cao, ví dụ 2026-08 ra 33570.90 thay vì 17686.90. Đơn `pending`, `cancelled` và `refunded` cũng được cộng, vì truy vấn chưa lọc `status`."
      en: "Revenue is too high in every month, e.g. 2026-08 shows 33570.90 instead of 17686.90. `pending`, `cancelled` and `refunded` orders are added too, because nothing filters `status`."
  - sql: |
      WITH monthly AS (
        SELECT to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
               SUM(i.quantity * i.unit_price) AS revenue
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid'
        GROUP BY 1
      )
      SELECT month, revenue, revenue - LEAD(revenue) OVER (ORDER BY month) AS change
      FROM monthly
      ORDER BY month;
    why:
      vi: "`change` là NULL ở 2026-11 thay vì 2026-08, tức mỗi tháng đang so với tháng sau nó. Xem lại `LAG` hay `LEAD`, và chiều `ORDER BY` trong `OVER`."
      en: "`change` is NULL in 2026-11 instead of 2026-08, so each month is compared with the one after it. Check `LAG` versus `LEAD`, and the `ORDER BY` direction in `OVER`."
  - sql: |
      WITH monthly AS (
        SELECT to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
               SUM(i.quantity * i.unit_price) AS revenue
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid'
        GROUP BY 1
      )
      SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) - revenue AS change
      FROM monthly
      ORDER BY month;
    why:
      vi: "`change` bị ngược dấu: 2026-09 ra -635.50 dù doanh thu tăng từ 17686.90 lên 18322.40. Phép trừ đang lấy tháng trước trừ tháng này."
      en: "`change` has the wrong sign: 2026-09 shows -635.50 although revenue rose from 17686.90 to 18322.40. The subtraction takes the previous month minus the current one."
  - sql: |
      WITH monthly AS (
        SELECT to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
               SUM(i.quantity * i.unit_price) AS revenue
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid'
        GROUP BY 1
      )
      SELECT month, revenue, revenue - LAG(revenue) OVER (PARTITION BY month ORDER BY month) AS change
      FROM monthly
      ORDER BY month;
    why:
      vi: "`change` là NULL ở cả bốn tháng. `PARTITION BY month` tách mỗi tháng thành một partition chỉ có một dòng, nên `LAG` không có dòng trước để đọc."
      en: "`change` is NULL in all four months. `PARTITION BY month` puts each month in a partition with a single row, so `LAG` has no previous row to read."
---
