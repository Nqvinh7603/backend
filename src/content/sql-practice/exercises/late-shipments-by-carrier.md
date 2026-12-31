---
order: 30
difficulty: medium
minutes: 10
access: free
kind: write
orderMatters: false
tables: [shipments]
title:
  vi: "Đơn vị nào giao trễ nhiều nhất"
  en: "Which carrier is late most often"
prompt:
  vi: |
    Shop hẹn khách giao trong 3 ngày kể từ lúc gửi. Đội vận hành cần so các đơn vị giao hàng.

    **Yêu cầu**

    Với mỗi `carrier`, đếm số đơn đã giao, số đơn giao trễ (**quá** 3 ngày, đúng 3 ngày vẫn kịp) và số đơn còn đang đi (`delivered_at` là NULL). Tỉ lệ trễ tính trên số đơn **đã giao**, làm tròn 1 chữ số.

    **Đầu ra**

    - Cột: `carrier`, `delivered`, `late`, `late_pct`, `in_transit`.
  en: |
    The shop promises delivery within 3 days of shipping. The operations team wants to compare carriers.

    **Task**

    For each `carrier`, count delivered shipments, late ones (**more than** 3 days, exactly 3 days is on time) and those still on the way (`delivered_at` is NULL). The late rate is over **delivered** shipments, rounded to 1 decimal.

    **Output**

    - Columns: `carrier`, `delivered`, `late`, `late_pct`, `in_transit`.
hints:
  - vi: "`COUNT(delivered_at)` không đếm dòng NULL, còn `COUNT(*)` thì đếm hết."
    en: "`COUNT(delivered_at)` skips NULL rows, while `COUNT(*)` counts everything."
  - vi: "Đếm có điều kiện: `COUNT(*) FILTER (WHERE …)`. Cộng ngày bằng `shipped_at + interval '3 days'`."
    en: "Count with a condition: `COUNT(*) FILTER (WHERE …)`. Add days with `shipped_at + interval '3 days'`."
  - vi: "Nhân với `100.0` trước khi chia, để phép chia không bị cắt phần lẻ."
    en: "Multiply by `100.0` before dividing, so the division keeps its decimals."
solution: |
  SELECT carrier,
         COUNT(delivered_at) AS delivered,
         COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') AS late,
         ROUND(100.0 * COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') / COUNT(delivered_at), 1) AS late_pct,
         COUNT(*) FILTER (WHERE delivered_at IS NULL) AS in_transit
  FROM shipments
  GROUP BY carrier;
explain:
  vi: |
    Đơn còn đang đi chưa biết trễ hay không, nên không được nằm ở mẫu số; tính cả nó thì đơn vị gửi nhiều đơn mới sẽ đẹp số hơn thực tế. Vì vậy báo cáo phải có thêm cột `in_transit`. `CityBike` giao 12 đơn, trễ 7; `FastShip` giao 18, trễ 11.
  en: |
    A shipment still on the way is not late or on time yet, so it does not belong in the denominator; counting it flatters a carrier with many fresh shipments. That is why the report also has an `in_transit` column. `CityBike` delivered 12 and was late on 7; `FastShip` delivered 18 and was late on 11.
mistakes:
  - sql: |
      SELECT carrier,
             COUNT(*) AS delivered,
             COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') AS late,
             ROUND(100.0 * COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') / COUNT(*), 1) AS late_pct,
             COUNT(*) FILTER (WHERE delivered_at IS NULL) AS in_transit
      FROM shipments
      GROUP BY carrier;
    why:
      vi: "`FastShip` ra 50.0% thay vì 61.1%: `COUNT(*)` tính cả 4 đơn còn đang đi vào số đã giao."
      en: "`FastShip` shows 50.0% instead of 61.1%: `COUNT(*)` counts the 4 shipments still on the way as delivered."
  - sql: |
      SELECT carrier,
             COUNT(delivered_at) AS delivered,
             COUNT(*) FILTER (WHERE delivered_at >= shipped_at + interval '3 days') AS late,
             ROUND(100.0 * COUNT(*) FILTER (WHERE delivered_at >= shipped_at + interval '3 days') / COUNT(delivered_at), 1) AS late_pct,
             COUNT(*) FILTER (WHERE delivered_at IS NULL) AS in_transit
      FROM shipments
      GROUP BY carrier;
    why:
      vi: "`EcoPost` ra 6 đơn trễ thay vì 4. Đơn giao đúng 3 ngày vẫn kịp hẹn: xem lại `>=` và `>`."
      en: "`EcoPost` shows 6 late shipments instead of 4. Exactly 3 days is still on time: check `>=` against `>`."
  - sql: |
      SELECT carrier,
             COUNT(delivered_at) AS delivered,
             COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') AS late,
             ROUND(100 * COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') / COUNT(delivered_at), 1) AS late_pct,
             COUNT(*) FILTER (WHERE delivered_at IS NULL) AS in_transit
      FROM shipments
      GROUP BY carrier;
    why:
      vi: "Tỉ lệ bị mất phần lẻ, 61.0 thay vì 61.1. Số nguyên chia số nguyên thì PostgreSQL bỏ phần dư trước khi `ROUND` kịp làm gì."
      en: "The rate loses its decimals, 61.0 instead of 61.1. Integer divided by integer drops the remainder before `ROUND` sees it."
  - sql: |
      SELECT carrier,
             COUNT(delivered_at) AS delivered,
             COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') AS late,
             ROUND(100.0 * COUNT(*) FILTER (WHERE delivered_at > shipped_at + interval '3 days') / COUNT(delivered_at), 1) AS late_pct,
             COUNT(*) FILTER (WHERE delivered_at IS NULL) AS in_transit
      FROM shipments
      WHERE delivered_at IS NOT NULL
      GROUP BY carrier;
    why:
      vi: "`in_transit` ra 0 ở mọi dòng. `WHERE` đã bỏ các đơn chưa giao trước khi đếm; điều kiện này nên nằm trong từng phép đếm."
      en: "`in_transit` is 0 everywhere. `WHERE` removed the undelivered shipments before counting; the condition belongs inside each count."
---
