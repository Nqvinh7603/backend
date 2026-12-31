---
order: 37
difficulty: hard
minutes: 14
access: pro
kind: write
orderMatters: false
tables: [users, orders, order_items]
title:
  vi: "Giá trị đơn: trung bình và trung vị"
  en: "Order value: average and median"
prompt:
  vi: |
    Sếp hỏi "khách thường mua bao nhiêu tiền?". Vài đơn laptop kéo số trung bình lên cao, nên cần thêm trung vị: một nửa số đơn thấp hơn, một nửa cao hơn.

    **Yêu cầu**

    Với mỗi quốc gia của khách, tính trên đơn `paid`: số đơn, giá trị đơn trung bình và trung vị, làm tròn 2 chữ số. Số đơn chẵn thì trung vị là trung bình của hai đơn ở giữa. Khách chưa khai quốc gia gom vào `Unknown`.

    **Đầu ra**

    - Cột: `country`, `orders`, `average`, `median`.
  en: |
    The boss asks "how much do customers usually spend?". A few laptop orders pull the average up, so the median is needed too: half of the orders are below it, half above.

    **Task**

    For each customer country, over `paid` orders: the number of orders, the average order value and the median, rounded to 2 decimals. With an even number of orders the median is the mean of the two middle ones. Customers with no country go into `Unknown`.

    **Output**

    - Columns: `country`, `orders`, `average`, `median`.
hints:
  - vi: "Tính tổng tiền từng đơn trong một CTE trước. Một dòng phải là một đơn, không phải một món hàng."
    en: "Compute each order's total in a CTE first. One row must be one order, not one line item."
  - vi: "Trung vị: `percentile_cont(0.5) WITHIN GROUP (ORDER BY total)`."
    en: "Median: `percentile_cont(0.5) WITHIN GROUP (ORDER BY total)`."
  - vi: "Nó trả về `double precision`; đổi sang `::numeric` thì `ROUND(…, 2)` mới chạy."
    en: "It returns `double precision`; cast it with `::numeric` for `ROUND(…, 2)` to work."
solution: |
  WITH bills AS (
    SELECT o.id, o.user_id, SUM(i.quantity * i.unit_price) AS total
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE o.status = 'paid'
    GROUP BY o.id
  )
  SELECT COALESCE(u.country, 'Unknown') AS country,
         COUNT(*) AS orders,
         ROUND(AVG(b.total), 2) AS average,
         ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY b.total)::numeric, 2) AS median
  FROM bills b
  JOIN users u ON u.id = b.user_id
  GROUP BY u.country;
explain:
  vi: |
    Ở VN, trung bình là 925.15 nhưng trung vị chỉ 398.00: quá nửa số đơn nhỏ hơn mức "trung bình" rất nhiều. Đo thời gian phản hồi của API cũng vậy, người ta nhìn p50, p95, p99 thay cho trung bình; đổi `0.5` thành `0.95` là ra p95.
  en: |
    In VN the average is 925.15 but the median is only 398.00: more than half of the orders are far below the "average". API response times are the same, which is why people look at p50, p95 and p99 instead of the average; change `0.5` to `0.95` to get p95.
mistakes:
  - sql: |
      WITH bills AS (
        SELECT o.id, o.user_id, SUM(i.quantity * i.unit_price) AS total
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid'
        GROUP BY o.id
      )
      SELECT COALESCE(u.country, 'Unknown') AS country,
             COUNT(*) AS orders,
             ROUND(AVG(b.total), 2) AS average,
             ROUND(percentile_disc(0.5) WITHIN GROUP (ORDER BY b.total)::numeric, 2) AS median
      FROM bills b
      JOIN users u ON u.id = b.user_id
      GROUP BY u.country;
    why:
      vi: "TH ra trung vị 484.00 thay vì 634.45. TH có 6 đơn, và `percentile_disc` chọn một đơn có thật thay vì lấy trung bình hai đơn ở giữa."
      en: "TH has a median of 484.00 instead of 634.45. TH has 6 orders, and `percentile_disc` picks one real order instead of averaging the two middle ones."
  - sql: |
      SELECT COALESCE(u.country, 'Unknown') AS country,
             COUNT(DISTINCT o.id) AS orders,
             ROUND(AVG(i.quantity * i.unit_price), 2) AS average,
             ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY i.quantity * i.unit_price)::numeric, 2) AS median
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      JOIN users u ON u.id = o.user_id
      WHERE o.status = 'paid'
      GROUP BY u.country;
    why:
      vi: "VN ra trung bình 452.73 thay vì 925.15. Đang tính trên từng món hàng, không phải từng đơn: cộng tiền theo đơn trước."
      en: "VN averages 452.73 instead of 925.15. This works on line items, not orders: add up each order first."
  - sql: |
      WITH bills AS (
        SELECT o.id, o.user_id, SUM(i.quantity * i.unit_price) AS total
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid'
        GROUP BY o.id
      )
      SELECT u.country AS country,
             COUNT(*) AS orders,
             ROUND(AVG(b.total), 2) AS average,
             ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY b.total)::numeric, 2) AS median
      FROM bills b
      JOIN users u ON u.id = b.user_id
      GROUP BY u.country;
    why:
      vi: "Số liệu đúng, nhưng 9 đơn của khách chưa khai quốc gia có `country` là NULL thay vì `Unknown`."
      en: "The numbers are right, but the 9 orders of customers with no country show NULL instead of `Unknown`."
---
