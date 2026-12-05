---
order: 4
difficulty: medium
minutes: 8
access: free
kind: write
orderMatters: false
tables: [users]
title:
  vi: Người chưa giới thiệu ai (bẫy NOT IN với NULL)
  en: Users who never referred anyone (the NOT IN NULL trap)
prompt:
  vi: |
    `users.referred_by` là id của người đã giới thiệu; phần lớn người dùng có cột này là NULL.

    **Yêu cầu**

    Tìm những người dùng **chưa giới thiệu ai**. Thử `WHERE id NOT IN (SELECT referred_by FROM users)` trước và xem vì sao nó trả về 0 dòng.

    **Đầu ra**

    - Cột: `user_id`, `email`.
  en: |
    `users.referred_by` is the id of the referrer; for most users it is NULL.

    **Task**

    Find the users who **never referred anyone**. Try `WHERE id NOT IN (SELECT referred_by FROM users)` first and see why it returns zero rows.

    **Output**

    - Columns: `user_id`, `email`.
hints:
  - vi: "`x NOT IN (1, 2, NULL)` nghĩa là `x <> 1 AND x <> 2 AND x <> NULL`; vế cuối là UNKNOWN nên cả biểu thức không bao giờ TRUE."
    en: "`x NOT IN (1, 2, NULL)` means `x <> 1 AND x <> 2 AND x <> NULL`; the last part is UNKNOWN, so the whole thing is never TRUE."
  - vi: "Dùng `NOT EXISTS`, hoặc lọc `WHERE referred_by IS NOT NULL` trong truy vấn con."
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
---
