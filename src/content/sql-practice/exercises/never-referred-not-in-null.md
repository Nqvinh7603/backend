---
order: 4
difficulty: medium
minutes: 8
access: pro
kind: write
orderMatters: false
tables: [users]
title:
  vi: Người chưa giới thiệu ai (bẫy NOT IN với NULL)
  en: Users who never referred anyone (the NOT IN NULL trap)
prompt:
  vi: |
    `users.referred_by` là id của người đã giới thiệu; nhiều người dùng có cột này là NULL.

    **Yêu cầu**

    Tìm những người dùng **chưa giới thiệu ai**. Thử `WHERE id NOT IN (SELECT referred_by FROM users)` trước và xem vì sao nó trả về 0 dòng.

    **Đầu ra**

    - Cột: `user_id`, `email`.
  en: |
    `users.referred_by` is the id of the referrer; for many users it is NULL.

    **Task**

    Find the users who **never referred anyone**. Try `WHERE id NOT IN (SELECT referred_by FROM users)` first and see why it returns zero rows.

    **Output**

    - Columns: `user_id`, `email`.
hints:
  - vi: "`x NOT IN (1, 2, NULL)` nghĩa là `x <> 1 AND x <> 2 AND x <> NULL`; vế cuối là UNKNOWN nên cả biểu thức không bao giờ TRUE."
    en: "`x NOT IN (1, 2, NULL)` means `x <> 1 AND x <> 2 AND x <> NULL`; the last part is UNKNOWN, so the whole thing is never TRUE."
  - vi: "Dùng `NOT EXISTS`, hoặc lọc `WHERE referred_by IS NOT NULL` trong subquery."
    en: "Use `NOT EXISTS`, or add `WHERE referred_by IS NOT NULL` inside the subquery."
solution: |
  SELECT u.id AS user_id, u.email
  FROM users u
  WHERE NOT EXISTS (SELECT 1 FROM users r WHERE r.referred_by = u.id);
explain:
  vi: |
    Chỉ cần một NULL trong danh sách là `NOT IN` không trả gì. `NOT EXISTS` so từng dòng bằng `=`, NULL chỉ làm dòng đó không khớp, nên an toàn. Đây là lý do nên mặc định dùng `NOT EXISTS` cho anti-join.
  en: |
    A single NULL in the list makes `NOT IN` return nothing. `NOT EXISTS` compares row by row with `=`; a NULL just fails to match, so it is safe. That is why `NOT EXISTS` is the default choice for anti-joins.
mistakes:
  - sql: |
      SELECT id AS user_id, email
      FROM users
      WHERE id NOT IN (SELECT referred_by FROM users);
    why:
      vi: "Ra 0 dòng. Hay gặp nhất: subquery `SELECT referred_by` trả về cả NULL, nên `id NOT IN (…)` chỉ có thể là FALSE hoặc UNKNOWN. Xem lại các dòng NULL bên trong subquery."
      en: "0 rows. The usual cause: the subquery `SELECT referred_by` also returns NULLs, so `id NOT IN (…)` can only be FALSE or UNKNOWN. Look at the NULL rows inside the subquery."
  - sql: |
      SELECT id AS user_id, email
      FROM users
      WHERE referred_by IS NULL;
    why:
      vi: "Đây là 16 người không được ai giới thiệu, nên có cả người dùng 1, người đã giới thiệu 2, 3 và 19. `referred_by` của một dòng cho biết ai giới thiệu người đó, không phải họ đã giới thiệu ai."
      en: "These are the 16 users nobody referred, so user 1 is listed despite having referred 2, 3 and 19. A row's `referred_by` says who referred that user, not whom they referred."
  - sql: |
      SELECT id AS user_id, email
      FROM users
      WHERE NOT EXISTS (SELECT 1 FROM users r WHERE r.referred_by = id);
    why:
      vi: "Ra đủ 40 người, kể cả 16 người đã giới thiệu người khác: điều kiện không hề xét tới dòng ở truy vấn ngoài. Trong subquery, `id` không kèm alias là `id` của bảng bên trong."
      en: "All 40 users come back, including the 16 who referred someone: the condition never looks at the outer row. Inside the subquery, `id` without an alias is the inner table's `id`."
---
