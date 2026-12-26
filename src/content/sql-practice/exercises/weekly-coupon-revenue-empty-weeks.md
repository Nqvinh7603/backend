---
order: 27
difficulty: hard
minutes: 18
access: pro
kind: write
orderMatters: true
tables: [orders, order_items]
title:
  vi: "Doanh thu mã SALE10 theo tuần, kể cả tuần trống"
  en: "Weekly SALE10 revenue, empty weeks included"
prompt:
  vi: |
    Biểu đồ của mã SALE10 bị nối liền qua những tuần không ai dùng mã, nên trông như lúc nào cũng có đơn.

    **Yêu cầu**

    Với mỗi tuần từ tuần bắt đầu thứ Hai **2026-08-03** tới hết tuần bắt đầu thứ Hai **2026-11-09** (15 tuần, giờ UTC), đếm số đơn `paid` dùng mã `SALE10` và tính doanh thu (`quantity * unit_price`). Tuần không có đơn vẫn phải có một dòng, với cả hai số bằng 0.

    **Đầu ra**

    - Cột: `week_start` (date, ngày thứ Hai), `orders`, `revenue`.
    - Thứ tự: `week_start` tăng dần; thứ tự dòng được chấm.
  en: |
    The SALE10 chart draws a straight line over the weeks when nobody used the coupon, so it looks as if orders never stopped.

    **Task**

    For every week from the one starting Monday **2026-08-03** through the one starting Monday **2026-11-09** (15 weeks, UTC), count the `paid` orders that used coupon `SALE10` and compute their revenue (`quantity * unit_price`). A week with no order still needs a row, with both numbers at 0.

    **Output**

    - Columns: `week_start` (date, the Monday), `orders`, `revenue`.
    - Order: `week_start` ascending; row order is graded.
hints:
  - vi: "`GROUP BY` chỉ tạo nhóm từ dòng có thật. Muốn có tuần trống thì phải tự tạo danh sách tuần trước."
    en: "`GROUP BY` only makes groups from rows that exist. To get empty weeks, build the list of weeks yourself first."
  - vi: "`generate_series(date '2026-08-03', date '2026-11-09', interval '7 days')` ra 15 tuần. `LEFT JOIN` đơn hàng vào đó; điều kiện về đơn đặt trong `ON`, không đặt trong `WHERE`."
    en: "`generate_series(date '2026-08-03', date '2026-11-09', interval '7 days')` gives the 15 weeks. `LEFT JOIN` the orders to it, with the order conditions in `ON`, not in `WHERE`."
  - vi: "Một đơn có nhiều dòng hàng nên đếm bằng `COUNT(DISTINCT o.id)`. Doanh thu của tuần trống là NULL: bọc bằng `COALESCE(…, 0)`."
    en: "An order has several items, so count with `COUNT(DISTINCT o.id)`. An empty week's revenue is NULL: wrap it in `COALESCE(…, 0)`."
solution: |
  WITH weeks AS (
    SELECT generate_series(date '2026-08-03', date '2026-11-09', interval '7 days')::date AS week_start
  )
  SELECT w.week_start,
         COUNT(DISTINCT o.id) AS orders,
         COALESCE(SUM(i.quantity * i.unit_price), 0) AS revenue
  FROM weeks w
  LEFT JOIN orders o
    ON date_trunc('week', o.created_at AT TIME ZONE 'UTC')::date = w.week_start
   AND o.status = 'paid'
   AND o.coupon_code = 'SALE10'
  LEFT JOIN order_items i ON i.order_id = o.id
  GROUP BY w.week_start
  ORDER BY w.week_start;
explain:
  vi: |
    Danh sách tuần làm bảng gốc, dữ liệu ghép vào bằng `LEFT JOIN`. Điều kiện trên `orders` mà đặt ở `WHERE` thì loại luôn các dòng NULL của tuần trống, và `LEFT JOIN` thành `INNER JOIN`. `date_trunc('week', …)` luôn trả về thứ Hai.
  en: |
    The list of weeks is the base table and the data joins it with `LEFT JOIN`. Conditions on `orders` placed in `WHERE` would drop the NULL rows of empty weeks and turn the `LEFT JOIN` into an `INNER JOIN`. `date_trunc('week', …)` always returns a Monday.
mistakes:
  - sql: |
      SELECT date_trunc('week', o.created_at AT TIME ZONE 'UTC')::date AS week_start,
             COUNT(DISTINCT o.id) AS orders,
             SUM(i.quantity * i.unit_price) AS revenue
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      WHERE o.status = 'paid' AND o.coupon_code = 'SALE10'
      GROUP BY 1
      ORDER BY 1;
    why:
      vi: "Chỉ có 5 dòng thay vì 15: các tuần không có đơn biến mất. `GROUP BY` chỉ tạo nhóm từ những dòng có thật."
      en: "There are 5 rows instead of 15: weeks without orders disappear. `GROUP BY` only makes groups from rows that exist."
  - sql: |
      WITH weeks AS (
        SELECT generate_series(date '2026-08-03', date '2026-11-09', interval '7 days')::date AS week_start
      )
      SELECT w.week_start,
             COUNT(*) AS orders,
             COALESCE(SUM(i.quantity * i.unit_price), 0) AS revenue
      FROM weeks w
      LEFT JOIN orders o
        ON date_trunc('week', o.created_at AT TIME ZONE 'UTC')::date = w.week_start
       AND o.status = 'paid'
       AND o.coupon_code = 'SALE10'
      LEFT JOIN order_items i ON i.order_id = o.id
      GROUP BY w.week_start
      ORDER BY w.week_start;
    why:
      vi: "Tuần trống ra 1 đơn, ví dụ 2026-08-10. `COUNT(*)` đếm cả dòng toàn NULL mà `LEFT JOIN` giữ lại."
      en: "Empty weeks show 1 order, e.g. 2026-08-10. `COUNT(*)` counts the all-NULL row that `LEFT JOIN` keeps."
  - sql: |
      WITH weeks AS (
        SELECT generate_series(date '2026-08-03', date '2026-11-09', interval '7 days')::date AS week_start
      )
      SELECT w.week_start,
             COUNT(o.id) AS orders,
             COALESCE(SUM(i.quantity * i.unit_price), 0) AS revenue
      FROM weeks w
      LEFT JOIN orders o
        ON date_trunc('week', o.created_at AT TIME ZONE 'UTC')::date = w.week_start
       AND o.status = 'paid'
       AND o.coupon_code = 'SALE10'
      LEFT JOIN order_items i ON i.order_id = o.id
      GROUP BY w.week_start
      ORDER BY w.week_start;
    why:
      vi: "Tuần 2026-08-03 ra 3 đơn thay vì 1. Đơn đó có ba dòng hàng, nên ghép với `order_items` làm nó lặp ba lần."
      en: "The week of 2026-08-03 shows 3 orders instead of 1. That order has three items, so joining `order_items` repeats it three times."
  - sql: |
      WITH weeks AS (
        SELECT generate_series(date '2026-08-03', date '2026-11-09', interval '7 days')::date AS week_start
      )
      SELECT w.week_start,
             COUNT(DISTINCT o.id) AS orders,
             SUM(i.quantity * i.unit_price) AS revenue
      FROM weeks w
      LEFT JOIN orders o
        ON date_trunc('week', o.created_at AT TIME ZONE 'UTC')::date = w.week_start
       AND o.status = 'paid'
       AND o.coupon_code = 'SALE10'
      LEFT JOIN order_items i ON i.order_id = o.id
      GROUP BY w.week_start
      ORDER BY w.week_start;
    why:
      vi: "Doanh thu của 10 tuần trống ra NULL thay vì 0. `SUM` không có dòng nào để cộng thì trả NULL."
      en: "Revenue is NULL instead of 0 in the 10 empty weeks. `SUM` returns NULL when it has nothing to add."
  - sql: |
      WITH weeks AS (
        SELECT generate_series(date '2026-08-03', date '2026-11-09', interval '7 days')::date AS week_start
      )
      SELECT w.week_start,
             COUNT(DISTINCT o.id) AS orders,
             COALESCE(SUM(i.quantity * i.unit_price), 0) AS revenue
      FROM weeks w
      LEFT JOIN orders o
        ON date_trunc('week', o.created_at AT TIME ZONE 'UTC')::date = w.week_start
       AND o.coupon_code = 'SALE10'
      LEFT JOIN order_items i ON i.order_id = o.id
      GROUP BY w.week_start
      ORDER BY w.week_start;
    why:
      vi: "Tuần 2026-08-10 ra 3596 dù đơn của tuần đó đã hoàn tiền. Điều kiện ghép mới xét mã giảm giá, chưa xét `status`."
      en: "The week of 2026-08-10 shows 3596 although its order was refunded. The join condition checks the coupon but not the `status`."
---
