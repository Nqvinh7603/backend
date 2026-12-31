---
order: 33
difficulty: hard
minutes: 18
access: pro_only
kind: write
orderMatters: false
tables: [bookings]
title:
  vi: "Lúc đông nhất có mấy cuộc họp cùng lúc"
  en: "How many meetings run at the same time at the peak"
prompt:
  vi: |
    Công ty muốn biết mỗi ngày cần tối đa bao nhiêu phòng họp, để quyết định có thuê thêm không.

    **Yêu cầu**

    Với mỗi ngày (theo giờ UTC), tìm số lịch đặt diễn ra **cùng một lúc** nhiều nhất, tính trên mọi phòng. Lịch kết thúc đúng lúc lịch khác bắt đầu thì không tính là cùng lúc.

    **Đầu ra**

    - Cột: `day` (kiểu date), `peak`.
  en: |
    The company wants to know how many meeting rooms it needs at most each day, to decide whether to rent more.

    **Task**

    For each day (in UTC), find the largest number of bookings running **at the same moment**, across all rooms. A booking that ends exactly when another starts does not count as running with it.

    **Output**

    - Columns: `day` (a date), `peak`.
hints:
  - vi: "Đổi mỗi lịch thành hai sự kiện: bắt đầu thì `+1`, kết thúc thì `-1`."
    en: "Turn each booking into two events: `+1` when it starts and `-1` when it ends."
  - vi: "Cộng dồn các sự kiện theo thời gian thì ra số cuộc họp đang diễn ra ở từng lúc."
    en: "A running total of the events over time gives the number of meetings in progress at each moment."
  - vi: "Cùng một thời điểm thì trừ trước, cộng sau: `ORDER BY at, delta`."
    en: "At the same moment, subtract before adding: `ORDER BY at, delta`."
solution: |
  WITH moves AS (
    SELECT starts_at AS at, 1 AS delta FROM bookings
    UNION ALL
    SELECT ends_at, -1 FROM bookings
  ), busy AS (
    SELECT at, SUM(delta) OVER (ORDER BY at, delta) AS in_use
    FROM moves
  )
  SELECT at::date AS day, MAX(in_use) AS peak
  FROM busy
  GROUP BY at::date;
explain:
  vi: |
    Cách này gọi là sweep line: chỉ sắp xếp một lần rồi đi từ trái sang phải, nên nhanh hơn nhiều so với ghép mọi lịch với nhau. Cùng cách đó trả lời được: lúc nào nhiều người online nhất, cần bao nhiêu tài xế, connection pool nên để bao nhiêu.
  en: |
    This is a sweep line: sort once, then walk from left to right, which is far cheaper than pairing every booking with every other. The same idea answers how many users were online at the peak, how many drivers you need, or how large a connection pool should be.
mistakes:
  - sql: |
      WITH moves AS (
        SELECT starts_at AS at, 1 AS delta FROM bookings
        UNION ALL
        SELECT ends_at, -1 FROM bookings
      ), busy AS (
        SELECT at, SUM(delta) OVER (ORDER BY at, delta DESC) AS in_use
        FROM moves
      )
      SELECT at::date AS day, MAX(in_use) AS peak
      FROM busy
      GROUP BY at::date;
    why:
      vi: "Ngày 18 ra 3 thay vì 2. Lúc 08:00 có hai lịch kết thúc và một lịch bắt đầu; cộng trước khi trừ thì ba lịch bị tính là cùng lúc."
      en: "November 18 gives 3 instead of 2. At 08:00 two bookings end and one starts; adding before subtracting counts all three at once."
  - sql: |
      SELECT starts_at::date AS day, COUNT(*) AS peak
      FROM bookings
      GROUP BY starts_at::date;
    why:
      vi: "Ra 5, 5 và 4: đây là số lịch trong cả ngày, không phải số lịch cùng một lúc."
      en: "This gives 5, 5 and 4: the number of bookings in the whole day, not at one moment."
  - sql: |
      SELECT day, MAX(n) AS peak
      FROM (
        SELECT a.id, a.starts_at::date AS day, COUNT(*) AS n
        FROM bookings a
        JOIN bookings b ON a.starts_at < b.ends_at AND b.starts_at < a.ends_at
        GROUP BY a.id, a.starts_at
      ) d
      GROUP BY day;
    why:
      vi: "Ngày 17 ra 5 thay vì 4. Lịch 6 kéo dài nên chạm cả bốn lịch kia, nhưng 9 và 10 nối tiếp nhau chứ không cùng lúc. Chạm một lịch dài khác với diễn ra cùng lúc."
      en: "November 17 gives 5 instead of 4. Booking 6 is long and touches the four others, but 9 and 10 follow each other. Touching one long booking is not running at the same time."
---
