---
order: 7
difficulty: medium
minutes: 12
access: free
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
  - vi: "Có `id` trong `ORDER BY` của cửa sổ thì hai giao dịch cùng giờ không bị cộng gộp (khung mặc định là RANGE)."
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
    Hàm cửa sổ giữ nguyên từng dòng (khác `GROUP BY`). Khung mặc định khi có `ORDER BY` là `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: các dòng cùng giá trị sắp xếp được cộng cùng lúc, nên cần khoá sắp xếp duy nhất.
  en: |
    Window functions keep every row (unlike `GROUP BY`). With `ORDER BY` the default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: peers with the same sort value are summed together, so you need a unique sort key.
---
