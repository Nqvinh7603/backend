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
mistakes:
  - sql: |
      WITH ledger AS (
        SELECT wallet_id,
               SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END) AS computed
        FROM transactions
        WHERE status = 'success'
        GROUP BY wallet_id
      )
      SELECT w.id AS wallet_id, w.balance AS stored, l.computed, w.balance - l.computed AS diff
      FROM wallets w
      LEFT JOIN ledger l ON l.wallet_id = w.id
      WHERE w.balance <> l.computed;
    why:
      vi: "Thiếu ví 34, có số dư 10.00 nhưng không có giao dịch nào. Tổng của nó là NULL, mà `10.00 <> NULL` ra UNKNOWN nên `WHERE` bỏ dòng này; `INNER JOIN` cũng làm mất ví đó."
      en: "Wallet 34 is missing: it holds 10.00 but has no transactions. Its sum is NULL, `10.00 <> NULL` is UNKNOWN and `WHERE` drops the row; an inner join loses this wallet too."
  - sql: |
      WITH ledger AS (
        SELECT wallet_id,
               SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END) AS computed
        FROM transactions
        GROUP BY wallet_id
      )
      SELECT w.id AS wallet_id, w.balance AS stored, COALESCE(l.computed, 0) AS computed,
             w.balance - COALESCE(l.computed, 0) AS diff
      FROM wallets w
      LEFT JOIN ledger l ON l.wallet_id = w.id
      WHERE w.balance <> COALESCE(l.computed, 0);
    why:
      vi: "Ra 23 ví thay vì 3, ví dụ ví 4 bị báo lệch 123.00 dù số dư đúng. `computed` đang cộng cả giao dịch `failed` và `pending`: xem lại điều kiện lọc giao dịch."
      en: "23 wallets instead of 3, e.g. wallet 4 is reported off by 123.00 although its balance is right. `computed` also adds `failed` and `pending` transactions: check how transactions are filtered."
  - sql: |
      WITH ledger AS (
        SELECT wallet_id,
               SUM(CASE WHEN type IN ('withdraw', 'transfer_out') THEN -amount ELSE amount END) AS computed
        FROM transactions
        WHERE status = 'success'
        GROUP BY wallet_id
      )
      SELECT w.id AS wallet_id, w.balance AS stored, COALESCE(l.computed, 0) AS computed,
             w.balance - COALESCE(l.computed, 0) AS diff
      FROM wallets w
      LEFT JOIN ledger l ON l.wallet_id = w.id
      WHERE w.balance <> COALESCE(l.computed, 0);
    why:
      vi: "Ra 23 ví thay vì 3: mỗi khoản phí 1.50 làm ví lệch thêm 3.00. `fee` là tiền ra nhưng đang được cộng vào: xem lại danh sách `type` trong `CASE`."
      en: "23 wallets instead of 3: every 1.50 fee shifts a wallet by another 3.00. `fee` is money out but is being added: check the list of `type` values in `CASE`."
  - sql: |
      WITH ledger AS (
        SELECT wallet_id,
               SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END) AS computed
        FROM transactions
        WHERE status = 'success'
        GROUP BY wallet_id
      )
      SELECT w.id AS wallet_id, w.balance AS stored, l.computed, w.balance - l.computed AS diff
      FROM wallets w
      LEFT JOIN ledger l ON l.wallet_id = w.id
      WHERE w.balance <> COALESCE(l.computed, 0);
    why:
      vi: "Ví 34 đã có mặt, nhưng `computed` và `diff` là NULL thay vì 0 và 10.00. NULL mới được xử lý ở `WHERE`, còn hai cột trong `SELECT` vẫn dùng giá trị gốc."
      en: "Wallet 34 is listed, but `computed` and `diff` are NULL instead of 0 and 10.00. The NULL is handled only in `WHERE`, while the two columns in `SELECT` still use the raw value."
---
