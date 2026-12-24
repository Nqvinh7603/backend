---
order: 16
difficulty: hard
minutes: 18
access: pro_only
kind: write
orderMatters: false
tables: [transactions]
title:
  vi: Chuỗi ngày hoạt động liên tiếp của mỗi ví
  en: Consecutive active-day streaks per wallet
prompt:
  vi: |
    Đội tăng trưởng muốn biết ví nào dùng đều đặn: ví "hoạt động" trong một ngày (UTC) nếu có ít nhất một giao dịch **thành công** hôm đó.

    **Yêu cầu**

    Tìm mọi chuỗi **từ 2 ngày liên tiếp trở lên** mà ví hoạt động, cho từng ví.

    **Đầu ra**

    - Cột: `wallet_id`, `streak_start` (date), `streak_end` (date), `days`.
  en: |
    The growth team wants to know which wallets are used steadily: a wallet is "active" on a day (UTC) if it has at least one **successful** transaction that day.

    **Task**

    Find every streak of **2 or more consecutive** active days, per wallet.

    **Output**

    - Columns: `wallet_id`, `streak_start` (date), `streak_end` (date), `days`.
hints:
  - vi: "Lấy các cặp (ví, ngày) khác nhau trước: `SELECT DISTINCT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day …`."
    en: "First take distinct (wallet, day) pairs: `SELECT DISTINCT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day …`."
  - vi: "Mẹo gaps-and-islands: `day - ROW_NUMBER() OVER (PARTITION BY wallet_id ORDER BY day)::int` không đổi trong một chuỗi liên tiếp."
    en: "Gaps-and-islands trick: `day - ROW_NUMBER() OVER (PARTITION BY wallet_id ORDER BY day)::int` stays constant inside a run."
  - vi: "Gom theo (ví, giá trị đó), lấy `MIN(day)`, `MAX(day)`, `COUNT(*)`, giữ `COUNT(*) >= 2`."
    en: "Group by (wallet, that value), take `MIN(day)`, `MAX(day)`, `COUNT(*)`, keep `COUNT(*) >= 2`."
solution: |
  WITH days AS (
    SELECT DISTINCT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day
    FROM transactions
    WHERE status = 'success'
  ), islands AS (
    SELECT wallet_id, day, day - (ROW_NUMBER() OVER (PARTITION BY wallet_id ORDER BY day))::int AS grp
    FROM days
  )
  SELECT wallet_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(*) AS days
  FROM islands
  GROUP BY wallet_id, grp
  HAVING COUNT(*) >= 2;
explain:
  vi: |
    Trong một chuỗi liên tiếp, ngày tăng 1 và số thứ tự cũng tăng 1, nên hiệu của chúng là hằng số; sang chuỗi mới thì hiệu nhảy. `DISTINCT` ở bước đầu là bắt buộc: hai giao dịch cùng ngày sẽ làm lệch số thứ tự.
  en: |
    Inside a run the day and the row number both grow by 1, so their difference is constant; a new run changes it. The `DISTINCT` step is essential: two transactions on the same day would throw the numbering off.
mistakes:
  - sql: |
      WITH days AS (
        SELECT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day
        FROM transactions
        WHERE status = 'success'
      ), islands AS (
        SELECT wallet_id, day, day - (ROW_NUMBER() OVER (PARTITION BY wallet_id ORDER BY day))::int AS grp
        FROM days
      )
      SELECT wallet_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(*) AS days
      FROM islands
      GROUP BY wallet_id, grp
      HAVING COUNT(*) >= 2;
    why:
      vi: "Ví 12 ra chuỗi 20–23/11 dù không có giao dịch ngày 22. Hai giao dịch cùng ngày 21 chiếm hai số thứ tự, làm ngày 23 rơi vào cùng nhóm: xem lại bước lấy ngày trước khi đánh số."
      en: "Wallet 12 gets a 20–23 November streak although it has nothing on the 22nd. Two transactions on the 21st take two row numbers, so the 23rd falls into the group: check the step before numbering."
  - sql: |
      WITH days AS (
        SELECT DISTINCT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day
        FROM transactions
      ), islands AS (
        SELECT wallet_id, day, day - (ROW_NUMBER() OVER (PARTITION BY wallet_id ORDER BY day))::int AS grp
        FROM days
      )
      SELECT wallet_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(*) AS days
      FROM islands
      GROUP BY wallet_id, grp
      HAVING COUNT(*) >= 2;
    why:
      vi: "Ví 21 ra một chuỗi 5 ngày (3–7/10) thay vì hai chuỗi 2 ngày. Ngày 5/10 chỉ có một giao dịch `failed`, không tính là hoạt động: bước lấy ngày chưa lọc `status`."
      en: "Wallet 21 gets one 5-day streak (3–7 October) instead of two 2-day ones. On 5 October it has only a `failed` transaction, which does not count: the step that lists days does not filter `status`."
  - sql: |
      WITH days AS (
        SELECT DISTINCT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day
        FROM transactions
        WHERE status = 'success'
      ), pairs AS (
        SELECT wallet_id, day, LAG(day) OVER (PARTITION BY wallet_id ORDER BY day) AS prev_day
        FROM days
      )
      SELECT wallet_id, prev_day AS streak_start, day AS streak_end, 2 AS days
      FROM pairs
      WHERE day - prev_day = 1;
    why:
      vi: "Chuỗi 5 ngày của ví 5 (10–14/11) bị tách thành bốn cặp 2 ngày. So mỗi ngày với ngày liền trước chỉ ra từng cặp; còn thiếu bước gom các ngày liên tiếp vào một nhóm."
      en: "Wallet 5's 5-day streak (10–14 November) is split into four pairs of 2 days. Comparing each day with the previous one only finds pairs; a step that groups consecutive days is still missing."
  - sql: |
      WITH days AS (
        SELECT DISTINCT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day
        FROM transactions
        WHERE status = 'success'
      ), islands AS (
        SELECT wallet_id, day, day - (ROW_NUMBER() OVER (PARTITION BY wallet_id ORDER BY day))::int AS grp
        FROM days
      )
      SELECT wallet_id, MIN(day) AS streak_start, MAX(day) AS streak_end, MAX(day) - MIN(day) AS days
      FROM islands
      GROUP BY wallet_id, grp
      HAVING COUNT(*) >= 2;
    why:
      vi: "Chuỗi nào cũng thiếu 1 ngày, ví dụ ví 5 (10–14/11) ra 4 thay vì 5. Ngày cuối trừ ngày đầu là khoảng cách giữa hai ngày, chưa tính ngày bắt đầu: xem lại cột `days`."
      en: "Every streak is 1 day short, e.g. wallet 5 (10–14 November) shows 4 instead of 5. Last day minus first day is the distance between them and leaves out the starting day: check the `days` column."
---
