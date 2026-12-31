---
order: 42
difficulty: medium
minutes: 10
access: free
kind: fix
orderMatters: false
tables: [transactions]
title:
  vi: "Sửa SQL của AI: số theo ngày lệch với báo cáo ở Việt Nam"
  en: "Fix the AI's SQL: daily numbers off for a report in Vietnam"
prompt:
  vi: |
    Kế toán ở Việt Nam đếm giao dịch từng ngày, tuần 09/11 tới 15/11/2026, và thấy hai ngày không khớp với web. Database chạy giờ UTC, còn kế toán tính ngày theo giờ Việt Nam (UTC+7).

    **Yêu cầu**

    Đếm mọi giao dịch (mọi `status`) theo ngày **giờ Việt Nam** trong tuần đó. Truy vấn của AI bên dưới sai; sửa lại.

    **Đầu ra**

    - Cột: `day` (chữ, dạng `2026-11-09`), `transactions`.
  en: |
    An accountant in Vietnam counts transactions per day for the week of November 9 to 15, 2026, and two days do not match the website. The database runs in UTC, while the accountant uses Vietnam time (UTC+7).

    **Task**

    Count all transactions (any `status`) per day in **Vietnam time** for that week. The AI's query below is wrong; fix it.

    **Output**

    - Columns: `day` (text, as `2026-11-09`), `transactions`.
hints:
  - vi: "Giao dịch lúc 23:30 UTC ngày 11 thì ở Việt Nam đã là 06:30 sáng ngày 12."
    en: "A transaction at 23:30 UTC on the 11th is already 06:30 on the 12th in Vietnam."
  - vi: "`created_at AT TIME ZONE 'Asia/Ho_Chi_Minh'` đổi sang giờ Việt Nam trước khi lấy ngày."
    en: "`created_at AT TIME ZONE 'Asia/Ho_Chi_Minh'` converts to Vietnam time before you take the day."
  - vi: "Hai mốc trong `WHERE` cũng phải là 0 giờ Việt Nam: `'2026-11-09 00:00+07'`."
    en: "The bounds in `WHERE` must be midnight in Vietnam too: `'2026-11-09 00:00+07'`."
buggy: |
  -- AI: "transactions per day, Nov 9 to 15"
  SELECT to_char(created_at, 'YYYY-MM-DD') AS day, COUNT(*) AS transactions
  FROM transactions
  WHERE created_at >= '2026-11-09' AND created_at < '2026-11-16'
  GROUP BY day;
solution: |
  SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, COUNT(*) AS transactions
  FROM transactions
  WHERE created_at >= '2026-11-09 00:00+07' AND created_at < '2026-11-16 00:00+07'
  GROUP BY day;
explain:
  vi: |
    Lưu bằng `timestamptz` là đúng; sai ở lúc cắt ngày. Có hai chỗ phải đổi cùng lúc, cột ngày và hai mốc lọc, sửa một chỗ thì ngày đầu và ngày cuối vẫn lệch. Nên dùng tên vùng `Asia/Ho_Chi_Minh` thay vì `+7`, vì nhiều nước đổi giờ theo mùa.
  en: |
    Storing `timestamptz` is right; the mistake is where the day is cut. Two places must change together, the day column and the filter bounds; fixing one still leaves the first and last day wrong. Prefer the zone name `Asia/Ho_Chi_Minh` over `+7`, since many countries change their clocks during the year.
mistakes:
  - sql: "@buggy"
    why:
      vi: "Ngày 11 ra 4 thay vì 3, ngày 12 ra 4 thay vì 5. Giao dịch lúc 23:30 UTC ngày 11 đã sang ngày 12 ở Việt Nam."
      en: "November 11 gives 4 instead of 3 and November 12 gives 4 instead of 5. The one at 23:30 UTC on the 11th is already the 12th in Vietnam."
  - sql: |
      SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, COUNT(*) AS transactions
      FROM transactions
      WHERE created_at >= '2026-11-09' AND created_at < '2026-11-16'
      GROUP BY day;
    why:
      vi: "Có thêm ngày 16, còn ngày 09 thiếu một giao dịch. Cột ngày đã theo giờ Việt Nam nhưng hai mốc trong `WHERE` vẫn là 0 giờ UTC."
      en: "November 16 appears and November 9 is one short. The day column is in Vietnam time, but the bounds in `WHERE` are still midnight UTC."
  - sql: |
      SELECT to_char(created_at::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, COUNT(*) AS transactions
      FROM transactions
      WHERE created_at >= '2026-11-09 00:00+07' AND created_at < '2026-11-16 00:00+07'
      GROUP BY day;
    why:
      vi: "Có ngày 08, tức là giờ bị trừ 7 thay vì cộng. `AT TIME ZONE` trên `timestamp` không có múi giờ thì đổi theo chiều ngược lại."
      en: "November 8 appears, so 7 hours were subtracted instead of added. On a `timestamp` without a zone, `AT TIME ZONE` converts the other way."
---
