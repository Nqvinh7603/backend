---
order: 21
difficulty: easy
minutes: 10
access: pro
kind: write
orderMatters: true
tables: [orders]
title:
  vi: "Đơn hàng theo tháng, mỗi trạng thái một cột"
  en: "Orders per month, one column per status"
prompt:
  vi: |
    Bảng điều khiển vận hành cần một dòng cho mỗi tháng và một cột cho mỗi trạng thái đơn.

    **Yêu cầu**

    Đếm đơn theo tháng tạo (UTC), tách thành bốn cột theo `status`. Tháng không có đơn ở trạng thái nào thì cột đó là 0, không phải NULL.

    **Đầu ra**

    - Cột: `month` (chuỗi `YYYY-MM`), `paid`, `pending`, `cancelled`, `refunded`.
    - Thứ tự: `month` tăng dần; thứ tự dòng được chấm.
  en: |
    The operations dashboard needs one row per month and one column per order status.

    **Task**

    Count orders by the month they were created (UTC), split into four columns by `status`. When a month has no order in a status, that column is 0, not NULL.

    **Output**

    - Columns: `month` (text `YYYY-MM`), `paid`, `pending`, `cancelled`, `refunded`.
    - Order: `month` ascending; row order is graded.
hints:
  - vi: "Kết quả chỉ có một dòng mỗi tháng, nên chỉ `GROUP BY` tháng. Trạng thái nằm trong từng cột, không nằm trong `GROUP BY`."
    en: "The result has one row per month, so `GROUP BY` the month only. The status goes into the columns, not into `GROUP BY`."
  - vi: "Mỗi cột là một phép đếm có điều kiện: `SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid`."
    en: "Each column is a conditional count: `SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid`."
  - vi: "PostgreSQL còn có cách viết ngắn hơn: `COUNT(*) FILTER (WHERE status = 'paid')`, tự ra 0 khi không có dòng nào khớp."
    en: "PostgreSQL also has a shorter form: `COUNT(*) FILTER (WHERE status = 'paid')`, which gives 0 when no row matches."
solution: |
  SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
         SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
         SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded
  FROM orders
  GROUP BY 1
  ORDER BY month;
explain:
  vi: |
    Pivot là gộp có điều kiện: mỗi cột tự chọn dòng nó đếm. `COUNT(x)` đếm mọi giá trị khác NULL, kể cả số 0; còn `SUM` trên toàn NULL ra NULL. Vì vậy dùng `SUM` với `ELSE 0`, hoặc `COUNT` không có `ELSE`.
  en: |
    A pivot is conditional aggregation: each column picks the rows it counts. `COUNT(x)` counts every non-NULL value, including 0, while `SUM` over only NULLs is NULL. So use `SUM` with `ELSE 0`, or `COUNT` without `ELSE`.
mistakes:
  - sql: |
      SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
             COUNT(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid,
             COUNT(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
             COUNT(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
             COUNT(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded
      FROM orders
      GROUP BY 1
      ORDER BY month;
    why:
      vi: "Bốn cột bằng nhau, ví dụ 2026-08 ra 20 ở cả bốn. `COUNT` đếm mọi giá trị khác NULL, nên số 0 từ `ELSE 0` cũng được đếm."
      en: "All four columns are equal, e.g. 2026-08 shows 20 in each. `COUNT` counts every non-NULL value, so the 0 from `ELSE 0` is counted too."
  - sql: |
      SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
             SUM(CASE WHEN status = 'paid' THEN 1 END) AS paid,
             SUM(CASE WHEN status = 'pending' THEN 1 END) AS pending,
             SUM(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled,
             SUM(CASE WHEN status = 'refunded' THEN 1 END) AS refunded
      FROM orders
      GROUP BY 1
      ORDER BY month;
    why:
      vi: "Tháng 2026-11 ra NULL ở `pending` thay vì 0. Không dòng nào khớp thì `CASE` toàn trả NULL, và `SUM` trên toàn NULL là NULL."
      en: "2026-11 shows NULL for `pending` instead of 0. When no row matches, `CASE` returns only NULLs, and `SUM` over only NULLs is NULL."
  - sql: |
      SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
             SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid,
             SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
             SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
             SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded
      FROM orders
      GROUP BY 1, status
      ORDER BY month;
    why:
      vi: "Mỗi tháng bị tách thành nhiều dòng, mỗi dòng chỉ có một cột khác 0. `status` đang nằm trong `GROUP BY`, nên mỗi trạng thái thành một nhóm riêng."
      en: "Each month is split into several rows with a single non-zero column. `status` is in `GROUP BY`, so every status becomes its own group."
---
