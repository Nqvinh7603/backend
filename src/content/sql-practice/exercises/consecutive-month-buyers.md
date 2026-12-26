---
order: 26
difficulty: medium
minutes: 15
access: pro
kind: write
orderMatters: false
tables: [orders]
title:
  vi: "Khách mua hai tháng liên tiếp"
  en: "Customers who bought two months in a row"
prompt:
  vi: |
    Đội giữ chân khách muốn biết ai quay lại mua ngay tháng sau.

    **Yêu cầu**

    Tìm mọi cặp tháng **liền nhau** (tháng 8 và 9, tháng 9 và 10…) mà cùng một khách có ít nhất một đơn `paid` trong mỗi tháng. Tháng tính theo UTC. Mua tháng 8 rồi tháng 10 thì không tính.

    **Đầu ra**

    - Cột: `user_id`, `month`, `next_month` (hai cột sau là chuỗi `YYYY-MM`).
    - Mỗi cặp tháng của một khách chỉ có một dòng.
  en: |
    The retention team wants to know who comes back to buy the very next month.

    **Task**

    Find every pair of **adjacent** months (August and September, September and October…) in which the same customer has at least one `paid` order in each. Months are in UTC. Buying in August and then in October does not count.

    **Output**

    - Columns: `user_id`, `month`, `next_month` (the last two are text, `YYYY-MM`).
    - One row per customer and pair of months.
hints:
  - vi: "Đưa dữ liệu về dạng mỗi khách, mỗi tháng một dòng trước: `SELECT DISTINCT user_id, date_trunc('month', …)`."
    en: "First reduce the data to one row per customer and month: `SELECT DISTINCT user_id, date_trunc('month', …)`."
  - vi: "`LEAD(month) OVER (PARTITION BY user_id ORDER BY month)` cho biết tháng mua kế tiếp của khách đó. Tháng ấy có thể cách nhiều tháng."
    en: "`LEAD(month) OVER (PARTITION BY user_id ORDER BY month)` gives that customer's next buying month. It may be several months away."
  - vi: "Giữ dòng có `next_month = month + interval '1 month'`, rồi mới đổi cả hai sang chuỗi bằng `to_char`."
    en: "Keep rows where `next_month = month + interval '1 month'`, and only then turn both into text with `to_char`."
solution: |
  WITH months AS (
    SELECT DISTINCT user_id, date_trunc('month', created_at AT TIME ZONE 'UTC')::date AS month
    FROM orders
    WHERE status = 'paid'
  ), pairs AS (
    SELECT user_id, month, LEAD(month) OVER (PARTITION BY user_id ORDER BY month) AS next_month
    FROM months
  )
  SELECT user_id, to_char(month, 'YYYY-MM') AS month, to_char(next_month, 'YYYY-MM') AS next_month
  FROM pairs
  WHERE next_month = month + interval '1 month';
explain:
  vi: |
    Giữ tháng ở kiểu ngày cho tới bước cuối thì phép cộng một tháng chạy đúng cả khi qua năm mới; so chuỗi hay so số tháng thì hỏng ở tháng 12. `DISTINCT` cần có vì hai đơn trong cùng một tháng sẽ làm `LEAD` trả về chính tháng đó.
  en: |
    Keeping the month as a date until the last step makes adding one month work across New Year too; comparing text or month numbers breaks in December. `DISTINCT` matters because two orders in one month would make `LEAD` return that same month.
mistakes:
  - sql: |
      WITH months AS (
        SELECT DISTINCT user_id, date_trunc('month', created_at AT TIME ZONE 'UTC')::date AS month
        FROM orders
        WHERE status = 'paid'
      ), pairs AS (
        SELECT user_id, month, LEAD(month) OVER (PARTITION BY user_id ORDER BY month) AS next_month
        FROM months
      )
      SELECT user_id, to_char(month, 'YYYY-MM') AS month, to_char(next_month, 'YYYY-MM') AS next_month
      FROM pairs
      WHERE next_month IS NOT NULL;
    why:
      vi: "Thừa 5 dòng, ví dụ khách 20 mua tháng 8 rồi tháng 10. `LEAD` trả về lần mua kế tiếp, dù cách bao xa: chưa kiểm hai tháng có liền nhau không."
      en: "There are 5 extra rows, e.g. customer 20 bought in August and then October. `LEAD` returns the next purchase however far away: nothing checks that the months are adjacent."
  - sql: |
      WITH months AS (
        SELECT DISTINCT user_id, date_trunc('month', created_at AT TIME ZONE 'UTC')::date AS month
        FROM orders
      ), pairs AS (
        SELECT user_id, month, LEAD(month) OVER (PARTITION BY user_id ORDER BY month) AS next_month
        FROM months
      )
      SELECT user_id, to_char(month, 'YYYY-MM') AS month, to_char(next_month, 'YYYY-MM') AS next_month
      FROM pairs
      WHERE next_month = month + interval '1 month';
    why:
      vi: "Có 14 dòng thay vì 7. Khách 2 không có đơn nào được thanh toán mà vẫn xuất hiện: truy vấn đang tính cả đơn `pending` và `cancelled`."
      en: "There are 14 rows instead of 7. Customer 2 has no paid order but still shows up: the query also counts `pending` and `cancelled` orders."
  - sql: |
      WITH months AS (
        SELECT DISTINCT user_id, date_trunc('month', created_at AT TIME ZONE 'UTC')::date AS month
        FROM orders
        WHERE status = 'paid'
      ), pairs AS (
        SELECT user_id, month, LEAD(month) OVER (ORDER BY user_id, month) AS next_month
        FROM months
      )
      SELECT user_id, to_char(month, 'YYYY-MM') AS month, to_char(next_month, 'YYYY-MM') AS next_month
      FROM pairs
      WHERE next_month = month + interval '1 month';
    why:
      vi: "Khách 1 chỉ mua tháng 9 mà vẫn có cặp 9–10. Thiếu `PARTITION BY user_id`, nên `LEAD` đọc sang tháng mua của khách kế bên."
      en: "Customer 1 bought only in September yet gets a September–October pair. Without `PARTITION BY user_id`, `LEAD` reads the next customer's month."
---
