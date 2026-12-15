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
---
