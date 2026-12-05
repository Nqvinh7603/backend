---
order: 17
difficulty: hard
minutes: 14
access: pro_only
kind: write
orderMatters: false
tables: [wallets, transactions]
title:
  vi: Đối soát số dư ví
  en: Reconcile wallet balances
prompt:
  vi: |
    Đối soát đêm kiểm tra `wallets.balance` có bằng tổng các giao dịch **thành công** hay không.

    **Yêu cầu**

    Tìm các ví bị lệch. Tiền vào: `deposit`, `transfer_in`; tiền ra: `withdraw`, `transfer_out`, `fee`. Ví không có giao dịch thì số dư tính ra là 0.

    **Đầu ra**

    - Cột: `wallet_id`, `stored`, `computed`, `diff` (`stored - computed`).
  en: |
    The nightly reconciliation checks that `wallets.balance` equals the sum of **successful** transactions.

    **Task**

    Find the wallets that drifted. In: `deposit`, `transfer_in`; out: `withdraw`, `transfer_out`, `fee`. A wallet with no transactions has a computed balance of 0.

    **Output**

    - Columns: `wallet_id`, `stored`, `computed`, `diff` (`stored - computed`).
hints:
  - vi: "Gộp `transactions` theo ví trong một CTE trước, rồi `LEFT JOIN` vào `wallets`."
    en: "Aggregate `transactions` per wallet in a CTE first, then `LEFT JOIN` it to `wallets`."
  - vi: "`COALESCE(computed, 0)` cho ví không có giao dịch; so sánh bằng `<>` sau khi đã COALESCE."
    en: "`COALESCE(computed, 0)` for wallets with no transactions; compare with `<>` after the COALESCE."
solution: |
  WITH ledger AS (
    SELECT wallet_id,
           SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END) AS computed
    FROM transactions
    WHERE status = 'success'
    GROUP BY wallet_id
  )
  SELECT w.id AS wallet_id, w.balance AS stored, COALESCE(l.computed, 0) AS computed,
         w.balance - COALESCE(l.computed, 0) AS diff
  FROM wallets w
  LEFT JOIN ledger l ON l.wallet_id = w.id
  WHERE w.balance <> COALESCE(l.computed, 0);
explain:
  vi: |
    Gộp trước rồi mới join thì không bị fan-out. Thiếu `COALESCE` thì ví 34 (không có giao dịch, số dư 10) biến mất vì `10 <> NULL` là UNKNOWN. Chú ý: bản ghi trùng (bài "Giao dịch bị ghi hai lần") cũng góp phần vào số tính ra.
  en: |
    Aggregating before joining avoids fan-out. Without `COALESCE`, wallet 34 (no transactions, balance 10) disappears because `10 <> NULL` is UNKNOWN. Note that the double-posted rows (the "Double-posted transactions" exercise) feed into the computed sum too.
---
