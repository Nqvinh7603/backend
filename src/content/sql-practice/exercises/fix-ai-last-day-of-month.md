---
order: 41
difficulty: easy
minutes: 6
access: free
kind: fix
orderMatters: false
tables: [transactions]
title:
  vi: "Sửa SQL của AI: báo cáo tháng 10 thiếu ngày cuối"
  en: "Fix the AI's SQL: the October report misses its last day"
prompt:
  vi: |
    Báo cáo cần số giao dịch **thành công** trong tháng 10/2026, theo từng loại.

    **Yêu cầu**

    Truy vấn của AI bên dưới chạy được nhưng tổng hụt 2 giao dịch; sửa lại. Ngày tính theo giờ UTC.

    **Đầu ra**

    - Cột: `type`, `transactions`.
  en: |
    The report needs the number of **successful** transactions in October 2026, per type.

    **Task**

    The AI's query below runs, but the total is 2 transactions short; fix it. Days are in UTC.

    **Output**

    - Columns: `type`, `transactions`.
hints:
  - vi: "`created_at` có cả giờ. `'2026-10-31'` được hiểu là `2026-10-31 00:00:00`."
    en: "`created_at` includes the time. `'2026-10-31'` means `2026-10-31 00:00:00`."
  - vi: "Lấy từ đầu tháng này tới **trước** đầu tháng sau: `>= '2026-10-01' AND < '2026-11-01'`."
    en: "Take from the start of the month to **before** the start of the next: `>= '2026-10-01' AND < '2026-11-01'`."
buggy: |
  -- AI: "successful transactions in October, per type"
  SELECT type, COUNT(*) AS transactions
  FROM transactions
  WHERE created_at BETWEEN '2026-10-01' AND '2026-10-31' AND status = 'success'
  GROUP BY type;
solution: |
  SELECT type, COUNT(*) AS transactions
  FROM transactions
  WHERE created_at >= '2026-10-01' AND created_at < '2026-11-01' AND status = 'success'
  GROUP BY type;
explain:
  vi: |
    Với cột có giờ, khoảng nửa mở `>= đầu tháng AND < đầu tháng sau` luôn đúng, không cần nhớ tháng có mấy ngày. `BETWEEN … AND '2026-11-01'` nhìn thì ổn nhưng tính luôn giao dịch lúc đúng 0 giờ ngày 1/11, và giao dịch đó bị đếm ở cả hai tháng.
  en: |
    For a column with a time, the half-open range `>= start AND < next start` is always right, and you never need to know how many days the month has. `BETWEEN … AND '2026-11-01'` looks fine but includes a transaction at exactly midnight on November 1, which then counts in both months.
mistakes:
  - sql: "@buggy"
    why:
      vi: "`deposit` ra 40 thay vì 41, `withdraw` ra 14 thay vì 15. `BETWEEN` dừng ở 0 giờ ngày 31/10 nên mất gần trọn ngày cuối tháng."
      en: "`deposit` is 40 instead of 41 and `withdraw` 14 instead of 15. `BETWEEN` stops at midnight on October 31, so almost the whole last day is lost."
  - sql: |
      SELECT type, COUNT(*) AS transactions
      FROM transactions
      WHERE created_at >= '2026-10-01' AND created_at < '2026-11-01'
      GROUP BY type;
    why:
      vi: "Đã đủ ngày, nhưng tính cả giao dịch `failed` và `pending`. Giữ lại điều kiện `status = 'success'`."
      en: "All days are there now, but `failed` and `pending` transactions count too. Keep the `status = 'success'` condition."
---
