---
order: 12
difficulty: hard
minutes: 14
access: pro
kind: write
orderMatters: false
tables: [transactions]
title:
  vi: Giao dịch bị ghi hai lần
  en: Double-posted transactions
prompt:
  vi: |
    Một lỗi retry đã ghi một số giao dịch nhiều lần: cùng `wallet_id`, `type`, `amount`, `created_at` nhưng khác `id`. Giữ bản có `id` nhỏ nhất, trả về **các id cần xoá**.

    Cột: `id`, `kept_id` (id của bản được giữ).
  en: |
    A retry bug posted some transactions more than once: same `wallet_id`, `type`, `amount`, `created_at`, different `id`. Keep the copy with the smallest `id` and return **the ids to delete**.

    Columns: `id`, `kept_id` (the id of the copy that stays).
hints:
  - vi: "Đánh số các bản trùng: `ROW_NUMBER() OVER (PARTITION BY wallet_id, type, amount, created_at ORDER BY id)`."
    en: "Number the copies: `ROW_NUMBER() OVER (PARTITION BY wallet_id, type, amount, created_at ORDER BY id)`."
  - vi: "Bản giữ lại là số 1; id của nó là `MIN(id) OVER (PARTITION BY …)`."
    en: "The kept copy is number 1; its id is `MIN(id) OVER (PARTITION BY …)`."
  - vi: "Lọc `rn > 1` ở truy vấn ngoài."
    en: "Filter `rn > 1` in the outer query."
solution: |
  SELECT id, kept_id
  FROM (
    SELECT id,
           ROW_NUMBER() OVER w AS rn,
           MIN(id) OVER w AS kept_id
    FROM transactions
    WINDOW w AS (PARTITION BY wallet_id, type, amount, created_at ORDER BY id)
  ) d
  WHERE rn > 1;
explain:
  vi: |
    Dựng truy vấn này thành `DELETE FROM transactions WHERE id IN (…)`. Để không tái diễn: thêm khoá idempotency (một cột `request_id` có ràng buộc UNIQUE) thay vì dò trùng theo nội dung, vì hai giao dịch thật cũng có thể giống hệt nhau.
  en: |
    Wrap it as `DELETE FROM transactions WHERE id IN (…)`. To stop it happening again, add an idempotency key (a `request_id` column with a UNIQUE constraint) rather than matching by content, since two real transactions can look identical.
---
