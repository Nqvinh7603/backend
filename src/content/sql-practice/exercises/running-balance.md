---
order: 7
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: true
tables: [transactions]
title:
  vi: Số dư luỹ kế của một ví
  en: Running balance of a wallet
prompt:
  vi: |
    Màn sao kê của ví `wallet_id = 21` hiện số dư sau từng giao dịch.

    **Yêu cầu**

    Liệt kê các giao dịch **thành công** của ví 21, kèm số tiền có dấu (`deposit`, `transfer_in` dương; `withdraw`, `transfer_out`, `fee` âm) và số dư luỹ kế sau mỗi giao dịch.

    **Đầu ra**

    - Cột: `id`, `created_at`, `signed_amount`, `running_balance`.
    - Thứ tự: `created_at`, rồi `id`; thứ tự dòng được chấm.
  en: |
    The statement screen of wallet `wallet_id = 21` shows the balance after each transaction.

    **Task**

    List the **successful** transactions of wallet 21 with a signed amount (`deposit`, `transfer_in` positive; `withdraw`, `transfer_out`, `fee` negative) and the running balance after each one.

    **Output**

    - Columns: `id`, `created_at`, `signed_amount`, `running_balance`.
    - Order: `created_at`, then `id`; row order is graded.
hints:
  - vi: "Số tiền có dấu: `CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END`."
    en: "Signed amount: `CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END`."
  - vi: "`SUM(…) OVER (ORDER BY created_at, id)` cộng dồn từ đầu tới dòng hiện tại."
    en: "`SUM(…) OVER (ORDER BY created_at, id)` adds up from the first row to the current one."
  - vi: "Có `id` trong `ORDER BY` của window thì hai giao dịch cùng giờ không bị cộng gộp (frame mặc định là RANGE)."
    en: "With `id` in the window's `ORDER BY`, two transactions at the same time are not summed together (the default frame is RANGE)."
solution: |
  SELECT id, created_at,
         CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END AS signed_amount,
         SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END)
           OVER (ORDER BY created_at, id) AS running_balance
  FROM transactions
  WHERE wallet_id = 21 AND status = 'success'
  ORDER BY created_at, id;
explain:
  vi: |
    Window function giữ nguyên từng dòng (khác `GROUP BY`). Frame mặc định khi có `ORDER BY` là `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: các dòng cùng giá trị sắp xếp được cộng cùng lúc, nên cần sort key duy nhất.
  en: |
    Window functions keep every row (unlike `GROUP BY`). With `ORDER BY` the default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: peers with the same sort value are summed together, so you need a unique sort key.
mistakes:
  - sql: |
      SELECT id, created_at,
             CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END AS signed_amount,
             SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END)
               OVER (ORDER BY created_at) AS running_balance
      FROM transactions
      WHERE wallet_id = 21 AND status = 'success'
      ORDER BY created_at, id;
    why:
      vi: "Giao dịch 50 ra số dư 353.50 thay vì 203.50. Nó cùng giờ với giao dịch 1050, và frame mặc định (`RANGE`) cộng các dòng cùng giờ một lượt: xem lại `ORDER BY` trong `OVER`."
      en: "Transaction 50 shows a balance of 353.50 instead of 203.50. It has the same time as 1050, and the default frame (`RANGE`) adds rows with equal times together: check the `ORDER BY` in `OVER`."
  - sql: |
      SELECT id, created_at,
             CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END AS signed_amount,
             SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END)
               OVER (ORDER BY created_at, id) AS running_balance
      FROM transactions
      WHERE wallet_id = 21
      ORDER BY created_at, id;
    why:
      vi: "Thừa hai giao dịch `failed` (3010 và 110) và số dư lệch theo: dòng 3011 ra -35.00 thay vì 55.00. `WHERE` mới lọc theo ví, chưa lọc `status`."
      en: "Two `failed` transactions (3010 and 110) are extra and skew the balance: row 3011 shows -35.00 instead of 55.00. `WHERE` filters the wallet but not the `status`."
  - sql: |
      SELECT id, created_at,
             CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END AS signed_amount,
             SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END)
               OVER (PARTITION BY wallet_id) AS running_balance
      FROM transactions
      WHERE wallet_id = 21 AND status = 'success'
      ORDER BY created_at, id;
    why:
      vi: "Dòng nào cũng ra 503.50, tức tổng cuối cùng của ví. `OVER` không có `ORDER BY` thì `SUM` tính trên cả partition, không cộng dồn từng dòng."
      en: "Every row shows 503.50, the wallet's final total. Without an `ORDER BY` in `OVER`, `SUM` runs over the whole partition instead of adding up row by row."
  - sql: |
      SELECT id, created_at,
             CASE WHEN type IN ('withdraw', 'transfer_out') THEN -amount ELSE amount END AS signed_amount,
             SUM(CASE WHEN type IN ('withdraw', 'transfer_out') THEN -amount ELSE amount END)
               OVER (ORDER BY created_at, id) AS running_balance
      FROM transactions
      WHERE wallet_id = 21 AND status = 'success'
      ORDER BY created_at, id;
    why:
      vi: "Phí ở giao dịch 20 ra 1.50 thay vì -1.50, nên mọi số dư từ đó cao hơn 3.00. `fee` là tiền ra nhưng đang rơi vào nhánh dương của `CASE`."
      en: "The fee in transaction 20 shows 1.50 instead of -1.50, so every balance from there on is 3.00 too high. `fee` is money out but lands in the positive branch of `CASE`."
---
