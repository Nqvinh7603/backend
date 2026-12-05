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
---
