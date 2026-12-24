---
order: 11
difficulty: medium
minutes: 8
access: pro
kind: write
orderMatters: false
tables: [wallets, transactions]
title:
  vi: Ví không có giao dịch thành công trong tháng 11
  en: Wallets with no successful transaction in November
prompt:
  vi: |
    Đội vận hành muốn nhắc các ví không dùng trong tháng 11/2026.

    **Yêu cầu**

    Tìm các ví **không có** giao dịch thành công nào trong tháng 11/2026 (UTC, từ `2026-11-01` tới trước `2026-12-01`). Ví chưa từng có giao dịch cũng tính.

    **Đầu ra**

    - Cột: `wallet_id`, `user_id`, `currency`.
  en: |
    Operations wants to nudge the wallets that were unused in November 2026.

    **Task**

    Find the wallets with **no** successful transaction in November 2026 (UTC, from `2026-11-01` up to but not including `2026-12-01`). Wallets that never had a transaction count too.

    **Output**

    - Columns: `wallet_id`, `user_id`, `currency`.
hints:
  - vi: "Đây là anti-join: giữ dòng bên trái khi bên phải **không** có dòng khớp."
    en: "This is an anti-join: keep a left row when the right side has **no** match."
  - vi: "`NOT EXISTS (SELECT 1 FROM transactions t WHERE t.wallet_id = w.id AND t.status = 'success' AND t.created_at >= … AND t.created_at < …)`"
    en: "`NOT EXISTS (SELECT 1 FROM transactions t WHERE t.wallet_id = w.id AND t.status = 'success' AND t.created_at >= … AND t.created_at < …)`"
  - vi: "Lọc khoảng thời gian nửa mở `>= đầu tháng AND < đầu tháng sau`, đừng dùng `BETWEEN … '2026-11-30'` (mất gần hết ngày cuối)."
    en: "Use a half-open range `>= month start AND < next month start`, not `BETWEEN … '2026-11-30'` (which loses most of the last day)."
solution: |
  SELECT w.id AS wallet_id, w.user_id, w.currency
  FROM wallets w
  WHERE NOT EXISTS (
    SELECT 1 FROM transactions t
    WHERE t.wallet_id = w.id
      AND t.status = 'success'
      AND t.created_at >= timestamptz '2026-11-01 00:00+00'
      AND t.created_at <  timestamptz '2026-12-01 00:00+00'
  );
explain:
  vi: |
    Ba cách viết anti-join: `NOT EXISTS`, `LEFT JOIN … WHERE t.id IS NULL` (điều kiện tháng phải nằm trong `ON`), và `NOT IN` (sai khi có NULL). PostgreSQL lập `NOT EXISTS` thành anti-join; `LEFT JOIN … IS NULL` chỉ được vậy khi cột kiểm NULL là cột join (`t.wallet_id IS NULL`), còn `t.id IS NULL` thì join xong mới lọc.
  en: |
    Three ways to write an anti-join: `NOT EXISTS`, `LEFT JOIN … WHERE t.id IS NULL` (the month filter must sit in `ON`), and `NOT IN` (wrong with NULLs). PostgreSQL plans `NOT EXISTS` as an anti-join; `LEFT JOIN … IS NULL` gets the same plan only when the NULL test is on the join column (`t.wallet_id IS NULL`), while `t.id IS NULL` joins first and filters after.
mistakes:
  - sql: |
      SELECT w.id AS wallet_id, w.user_id, w.currency
      FROM wallets w
      WHERE NOT EXISTS (
        SELECT 1 FROM transactions t
        WHERE t.wallet_id = w.id
          AND t.status = 'success'
          AND t.created_at BETWEEN '2026-11-01' AND '2026-11-30'
      );
    why:
      vi: "Thừa ví 13, ví có một giao dịch thành công lúc 10:00 ngày 30/11. Mốc cuối `'2026-11-30'`, kể cả trong `BETWEEN`, là 00:00 ngày 30, nên gần trọn ngày cuối tháng bị bỏ sót."
      en: "Wallet 13 is extra: it has a successful transaction at 10:00 on 30 November. An end point of `'2026-11-30'`, also in `BETWEEN`, means 00:00 on the 30th, so almost the whole last day is missed."
  - sql: |
      SELECT w.id AS wallet_id, w.user_id, w.currency
      FROM wallets w
      LEFT JOIN transactions t ON t.wallet_id = w.id
      WHERE t.id IS NULL
        AND t.status = 'success'
        AND t.created_at >= '2026-11-01'
        AND t.created_at < '2026-12-01';
    why:
      vi: "Ra 0 dòng dù có 10 ví không hoạt động. `LEFT JOIN` giữ mỗi ví đó bằng một dòng có `status` là NULL; `JOIN` thường hay điều kiện `status` ở `WHERE` làm mất dòng này, còn `COUNT(*)` đếm nó là 1."
      en: "0 rows, although 10 wallets are idle. `LEFT JOIN` keeps each as one row where `status` is NULL; a plain `JOIN` or a `status` condition in `WHERE` loses that row, and `COUNT(*)` counts it as 1."
  - sql: |
      SELECT DISTINCT w.id AS wallet_id, w.user_id, w.currency
      FROM wallets w
      JOIN transactions t ON t.wallet_id = w.id
      WHERE t.status = 'success'
        AND (t.created_at < '2026-11-01' OR t.created_at >= '2026-12-01');
    why:
      vi: "Ra 35 ví có giao dịch ngoài tháng 11 và thiếu cả 10 ví cần tìm. Đảo điều kiện tháng chỉ chọn ra các giao dịch khác, còn đề cần ví không có dòng nào khớp trong tháng 11."
      en: "You get the 35 wallets with a transaction outside November and none of the 10 you need. Flipping the month filter only picks other transactions; the task needs wallets with no match in November."
  - sql: |
      SELECT DISTINCT w.id AS wallet_id, w.user_id, w.currency
      FROM wallets w
      JOIN transactions t ON t.wallet_id = w.id
      WHERE t.status <> 'success'
        AND t.created_at >= '2026-11-01'
        AND t.created_at < '2026-12-01';
    why:
      vi: "Đây là 12 ví có giao dịch `failed` hoặc `pending` trong tháng 11, mà ví nào cũng có cả giao dịch thành công. Có giao dịch không thành công khác với không có giao dịch thành công."
      en: "These are 12 wallets with a `failed` or `pending` transaction in November, and each has a successful one too. Having an unsuccessful transaction is not the same as having no successful one."
---
