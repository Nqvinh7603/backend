---
order: 22
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: false
tables: [transactions]
title:
  vi: "Số ngày từ giao dịch trước của ví"
  en: "Days since the wallet's previous transaction"
prompt:
  vi: |
    Đội chăm sóc khách hàng xem một ví đã im lặng bao lâu trước mỗi giao dịch.

    **Yêu cầu**

    Với mỗi giao dịch **thành công** của ba ví 5, 12 và 21, tính số ngày kể từ giao dịch thành công liền trước **của chính ví đó**. Lấy hiệu của hai ngày theo UTC. Giao dịch đầu tiên của ví thì để NULL.

    Trong một ví, xếp giao dịch theo `created_at`, rồi `id`.

    **Đầu ra**

    - Cột: `id`, `wallet_id`, `day` (date), `days_since_previous`.
  en: |
    The support team looks at how long a wallet was quiet before each transaction.

    **Task**

    For each **successful** transaction of wallets 5, 12 and 21, compute the number of days since the previous successful transaction **of the same wallet**. Subtract the two UTC dates. Leave NULL for a wallet's first transaction.

    Within a wallet, order transactions by `created_at`, then `id`.

    **Output**

    - Columns: `id`, `wallet_id`, `day` (date), `days_since_previous`.
hints:
  - vi: "Bạn cần đọc giá trị của dòng liền trước mà vẫn giữ nguyên từng dòng. Window function nào làm việc đó?"
    en: "You need a value from the previous row while keeping every row. Which window function does that?"
  - vi: "`LAG(day) OVER (PARTITION BY wallet_id ORDER BY created_at, id)`: `PARTITION BY` để không đọc sang ví khác."
    en: "`LAG(day) OVER (PARTITION BY wallet_id ORDER BY created_at, id)`: `PARTITION BY` keeps it from reading another wallet's row."
  - vi: "Hai `date` trừ nhau ra số ngày: `(created_at AT TIME ZONE 'UTC')::date - LAG(…) OVER (…)`. Dòng đầu của ví tự ra NULL."
    en: "Subtracting two `date` values gives days: `(created_at AT TIME ZONE 'UTC')::date - LAG(…) OVER (…)`. A wallet's first row is NULL by itself."
solution: |
  SELECT id, wallet_id,
         (created_at AT TIME ZONE 'UTC')::date AS day,
         (created_at AT TIME ZONE 'UTC')::date
           - LAG((created_at AT TIME ZONE 'UTC')::date)
               OVER (PARTITION BY wallet_id ORDER BY created_at, id) AS days_since_previous
  FROM transactions
  WHERE status = 'success' AND wallet_id IN (5, 12, 21)
  ORDER BY wallet_id, created_at, id;
explain:
  vi: |
    `LAG` đọc dòng liền trước trong cùng partition, không có thì trả NULL. NULL ở đây có nghĩa là chưa có gì để so; đổi thành 0 sẽ lẫn với hai giao dịch trong cùng một ngày. `WHERE` chạy trước window function, nên giao dịch `failed` không chen vào giữa.
  en: |
    `LAG` reads the previous row of the same partition and returns NULL if there is none. NULL here means there is nothing to compare with; turning it into 0 would mix it up with two transactions on one day. `WHERE` runs before window functions, so `failed` rows do not get in between.
mistakes:
  - sql: |
      SELECT id, wallet_id,
             (created_at AT TIME ZONE 'UTC')::date AS day,
             (created_at AT TIME ZONE 'UTC')::date
               - LAG((created_at AT TIME ZONE 'UTC')::date)
                   OVER (ORDER BY wallet_id, created_at, id) AS days_since_previous
      FROM transactions
      WHERE status = 'success' AND wallet_id IN (5, 12, 21)
      ORDER BY wallet_id, created_at, id;
    why:
      vi: "Giao dịch đầu của ví 12 (id 23) ra -45 thay vì NULL. Thiếu `PARTITION BY`, nên `LAG` đọc sang giao dịch cuối của ví 5."
      en: "Wallet 12's first transaction (id 23) shows -45 instead of NULL. Without `PARTITION BY`, `LAG` reads the last transaction of wallet 5."
  - sql: |
      SELECT id, wallet_id,
             (created_at AT TIME ZONE 'UTC')::date AS day,
             (created_at AT TIME ZONE 'UTC')::date
               - LAG((created_at AT TIME ZONE 'UTC')::date)
                   OVER (PARTITION BY wallet_id ORDER BY created_at, id) AS days_since_previous
      FROM transactions
      WHERE wallet_id IN (5, 12, 21)
      ORDER BY wallet_id, created_at, id;
    why:
      vi: "Thừa các giao dịch không thành công, và khoảng cách bị ngắn lại: dòng 3005 ra 6 ngày thay vì 16. Truy vấn chưa lọc `status`."
      en: "Unsuccessful transactions are included and they shorten the gaps: row 3005 shows 6 days instead of 16. The query does not filter `status`."
  - sql: |
      SELECT id, wallet_id,
             (created_at AT TIME ZONE 'UTC')::date AS day,
             (created_at AT TIME ZONE 'UTC')::date
               - LEAD((created_at AT TIME ZONE 'UTC')::date)
                   OVER (PARTITION BY wallet_id ORDER BY created_at, id) AS days_since_previous
      FROM transactions
      WHERE status = 'success' AND wallet_id IN (5, 12, 21)
      ORDER BY wallet_id, created_at, id;
    why:
      vi: "Số ngày ra âm, và NULL nằm ở giao dịch cuối của ví. `LEAD` đọc dòng kế tiếp; ở đây cần dòng liền trước."
      en: "The days are negative, and NULL sits on each wallet's last transaction. `LEAD` reads the next row; this task needs the previous one."
  - sql: |
      SELECT id, wallet_id,
             (created_at AT TIME ZONE 'UTC')::date AS day,
             COALESCE((created_at AT TIME ZONE 'UTC')::date
               - LAG((created_at AT TIME ZONE 'UTC')::date)
                   OVER (PARTITION BY wallet_id ORDER BY created_at, id), 0) AS days_since_previous
      FROM transactions
      WHERE status = 'success' AND wallet_id IN (5, 12, 21)
      ORDER BY wallet_id, created_at, id;
    why:
      vi: "Ba giao dịch đầu tiên của ba ví ra 0 thay vì NULL. Số 0 có nghĩa khác: hai giao dịch trong cùng một ngày, như dòng 3007."
      en: "The first transaction of each wallet shows 0 instead of NULL. Zero means something else: two transactions on the same day, as in row 3007."
---
