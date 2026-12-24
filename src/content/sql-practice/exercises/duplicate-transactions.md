---
order: 12
difficulty: hard
minutes: 14
access: pro_only
kind: write
orderMatters: false
tables: [transactions]
title:
  vi: Giao dịch bị ghi hai lần
  en: Double-posted transactions
prompt:
  vi: |
    Một lỗi retry đã ghi một số giao dịch 2 lần trở lên: cùng `wallet_id`, `type`, `amount`, `created_at` nhưng khác `id`.

    **Yêu cầu**

    Giữ bản có `id` nhỏ nhất của mỗi nhóm trùng, trả về **các id cần xoá**.

    **Đầu ra**

    - Cột: `id`, `kept_id` (id của bản được giữ).
  en: |
    A retry bug posted some transactions 2 or more times: same `wallet_id`, `type`, `amount`, `created_at`, different `id`.

    **Task**

    Keep the copy with the smallest `id` in each duplicate group and return **the ids to delete**.

    **Output**

    - Columns: `id`, `kept_id` (the id of the copy that stays).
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
    Dựng truy vấn này thành `DELETE FROM transactions WHERE id IN (…)`. Để không tái diễn: thêm idempotency key (một cột `request_id` có constraint UNIQUE) thay vì dò trùng theo nội dung, vì hai giao dịch thật cũng có thể giống hệt nhau.
  en: |
    Wrap it as `DELETE FROM transactions WHERE id IN (…)`. To stop it happening again, add an idempotency key (a `request_id` column with a UNIQUE constraint) rather than matching by content, since two real transactions can look identical.
mistakes:
  - sql: |
      SELECT MAX(id) AS id, MIN(id) AS kept_id
      FROM transactions
      GROUP BY wallet_id, type, amount, created_at
      HAVING COUNT(*) > 1;
    why:
      vi: "Thiếu id 1008: giao dịch 8 có hai bản trùng là 1008 và 2008. `GROUP BY` gom mỗi nhóm thành một dòng, nên `MAX(id)` chỉ lấy được một bản để xoá."
      en: "Id 1008 is missing: transaction 8 has two extra copies, 1008 and 2008. `GROUP BY` collapses each group into one row, so `MAX(id)` finds only one copy to delete."
  - sql: |
      SELECT b.id, a.id AS kept_id
      FROM transactions a
      JOIN transactions b
        ON b.wallet_id = a.wallet_id AND b.type = a.type
       AND b.amount = a.amount AND b.created_at = a.created_at
       AND b.id > a.id;
    why:
      vi: "Thừa cặp 2008 và 1008. Nhóm này có ba bản (8, 1008, 2008), nên self-join ghép luôn hai bản cần xoá với nhau, trong khi `kept_id` phải là id nhỏ nhất của nhóm."
      en: "The pair 2008 and 1008 is extra. That group has three copies (8, 1008, 2008), so the self-join also pairs the two copies to delete, while `kept_id` must be the group's smallest id."
  - sql: |
      SELECT id, kept_id
      FROM (
        SELECT id,
               COUNT(*) OVER (PARTITION BY wallet_id, type, amount, created_at) AS copies,
               MIN(id) OVER (PARTITION BY wallet_id, type, amount, created_at) AS kept_id
        FROM transactions
      ) d
      WHERE copies > 1;
    why:
      vi: "Thừa bốn dòng có `id` bằng `kept_id` (8, 22, 50, 51), chính là các bản cần giữ. Lọc theo số bản trong nhóm sẽ lấy cả nhóm, nên xoá theo danh sách này là mất luôn bản gốc."
      en: "Four extra rows have `id` equal to `kept_id` (8, 22, 50, 51): the copies to keep. Filtering by group size selects the whole group, so deleting this list would lose the originals too."
  - sql: |
      SELECT id, kept_id
      FROM (
        SELECT id,
               ROW_NUMBER() OVER w AS rn,
               MIN(id) OVER w AS kept_id
        FROM transactions
        WINDOW w AS (PARTITION BY wallet_id, type, amount ORDER BY id)
      ) d
      WHERE rn > 1;
    why:
      vi: "Thừa id 3007 và 3012, hai khoản phí 1.50 hợp lệ. Mỗi khoản giống một khoản phí trước đó của cùng ví nhưng khác giờ: xem lại các cột trong `PARTITION BY`."
      en: "Ids 3007 and 3012 are extra: two legitimate fees of 1.50. Each looks like an earlier fee of the same wallet but has a different time: check the columns in `PARTITION BY`."
---
