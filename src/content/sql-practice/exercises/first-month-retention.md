---
order: 38
difficulty: hard
minutes: 16
access: pro_only
kind: write
orderMatters: false
tables: [orders]
title:
  vi: "Khách mới có quay lại tháng sau không"
  en: "Do new buyers come back the next month"
prompt:
  vi: |
    Quảng cáo kéo khách mới về, nhưng họ có mua tiếp không? Cách xem là chia khách theo tháng mua đầu tiên (cohort).

    **Yêu cầu**

    Chỉ tính đơn `paid`. Với mỗi tháng, đếm số khách có đơn **đầu tiên** trong tháng đó, và bao nhiêu người trong số họ mua tiếp ở **đúng tháng kế tiếp**. Tháng không ai quay lại vẫn hiện, với số 0.

    **Đầu ra**

    - Cột: `first_month` (dạng `2026-08`), `new_buyers`, `came_back`.
  en: |
    Ads bring new buyers, but do they buy again? One way to see it is to group buyers by the month of their first order (a cohort).

    **Task**

    Count `paid` orders only. For each month, count the buyers whose **first** order was in that month, and how many of them bought again in **the very next month**. A month nobody came back from still appears, with 0.

    **Output**

    - Columns: `first_month` (as `2026-08`), `new_buyers`, `came_back`.
hints:
  - vi: "Rút mỗi khách về một dòng cho mỗi tháng có mua: `SELECT DISTINCT user_id, date_trunc('month', created_at)`."
    en: "Reduce each buyer to one row per month with a purchase: `SELECT DISTINCT user_id, date_trunc('month', created_at)`."
  - vi: "Tháng đầu tiên là `MIN(month)` theo khách."
    en: "The first month is `MIN(month)` per buyer."
  - vi: "`LEFT JOIN` lại các tháng có mua, với điều kiện tháng đó bằng tháng đầu cộng `interval '1 month'`."
    en: "`LEFT JOIN` the purchase months again, where the month equals the first month plus `interval '1 month'`."
solution: |
  WITH months AS (
    SELECT DISTINCT user_id, date_trunc('month', created_at)::date AS month
    FROM orders
    WHERE status = 'paid'
  ), firsts AS (
    SELECT user_id, MIN(month) AS month
    FROM months
    GROUP BY user_id
  )
  SELECT to_char(f.month, 'YYYY-MM') AS first_month,
         COUNT(*) AS new_buyers,
         COUNT(m.user_id) AS came_back
  FROM firsts f
  LEFT JOIN months m ON m.user_id = f.user_id AND m.month = (f.month + interval '1 month')::date
  GROUP BY f.month;
explain:
  vi: |
    Tháng 8 có 14 khách mới, 4 người quay lại; tháng 10 có 7 khách mới, không ai quay lại. Nhìn tổng số đơn thì khó thấy chuyện này. Tháng gần nhất luôn trông xấu vì tháng kế tiếp chưa diễn ra, nên đừng kết luận từ dòng cuối.
  en: |
    August had 14 new buyers and 4 came back; October had 7 and none came back. The total number of orders hides this. The latest month always looks bad because its next month has not happened yet, so do not draw conclusions from the last row.
mistakes:
  - sql: |
      WITH months AS (
        SELECT DISTINCT user_id, date_trunc('month', created_at)::date AS month
        FROM orders
        WHERE status = 'paid'
      ), firsts AS (
        SELECT user_id, MIN(month) AS month
        FROM months
        GROUP BY user_id
      )
      SELECT to_char(f.month, 'YYYY-MM') AS first_month,
             COUNT(*) AS new_buyers,
             COUNT(m.user_id) AS came_back
      FROM firsts f
      JOIN months m ON m.user_id = f.user_id AND m.month = (f.month + interval '1 month')::date
      GROUP BY f.month;
    why:
      vi: "Thiếu tháng 10 và 11, còn tháng 8 chỉ có 4 khách mới thay vì 14. `JOIN` bỏ mọi khách không quay lại; `LEFT JOIN` giữ họ."
      en: "October and November are missing, and August has 4 new buyers instead of 14. `JOIN` drops everyone who did not return; `LEFT JOIN` keeps them."
  - sql: |
      WITH months AS (
        SELECT DISTINCT user_id, date_trunc('month', created_at)::date AS month
        FROM orders
        WHERE status = 'paid'
      ), firsts AS (
        SELECT user_id, MIN(month) AS month
        FROM months
        GROUP BY user_id
      )
      SELECT to_char(f.month, 'YYYY-MM') AS first_month,
             COUNT(DISTINCT f.user_id) AS new_buyers,
             COUNT(DISTINCT m.user_id) AS came_back
      FROM firsts f
      LEFT JOIN months m ON m.user_id = f.user_id AND m.month > f.month
      GROUP BY f.month;
    why:
      vi: "Tháng 8 ra 7 người quay lại thay vì 4. Đang tính cả người mua lại ở bất kỳ tháng nào sau đó, còn đề hỏi đúng tháng kế tiếp."
      en: "August shows 7 returning buyers instead of 4. This counts a purchase in any later month, while the task asks for the very next one."
  - sql: |
      WITH months AS (
        SELECT DISTINCT user_id, date_trunc('month', created_at)::date AS month
        FROM orders
        WHERE status = 'paid'
      )
      SELECT to_char(f.month, 'YYYY-MM') AS first_month,
             COUNT(*) AS new_buyers,
             COUNT(m.user_id) AS came_back
      FROM months f
      LEFT JOIN months m ON m.user_id = f.user_id AND m.month = (f.month + interval '1 month')::date
      GROUP BY f.month;
    why:
      vi: "Tháng 9 ra 15 khách mới thay vì 11. Khách đã mua từ tháng 8 cũng bị coi là mới: cần tháng mua đầu tiên của từng người."
      en: "September shows 15 new buyers instead of 11. People who already bought in August count as new: use each buyer's first month."
---
