---
order: 13
difficulty: medium
minutes: 8
access: pro
kind: write
orderMatters: false
tables: [users]
title:
  vi: Email trùng khi bỏ qua hoa thường
  en: Emails duplicated ignoring case
prompt:
  vi: |
    Cột `email` không có ràng buộc duy nhất, và vài người đăng ký hai lần với email chỉ khác hoa thường. Tìm các email (viết thường) có từ hai tài khoản trở lên.

    Cột: `email`, `accounts` (số tài khoản), `user_ids` (các id nối bằng dấu phẩy, tăng dần, ví dụ `7,31`).
  en: |
    `email` has no unique constraint, and a few people signed up twice with emails that differ only in case. Find the (lower-cased) emails with two or more accounts.

    Columns: `email`, `accounts` (number of accounts), `user_ids` (ids joined by commas, ascending, e.g. `7,31`).
hints:
  - vi: "Gom nhóm theo `lower(email)`."
    en: "Group by `lower(email)`."
  - vi: "`string_agg(id::text, ',' ORDER BY id)` nối id theo thứ tự."
    en: "`string_agg(id::text, ',' ORDER BY id)` joins the ids in order."
solution: |
  SELECT lower(email) AS email, COUNT(*) AS accounts, string_agg(id::text, ',' ORDER BY id) AS user_ids
  FROM users
  GROUP BY lower(email)
  HAVING COUNT(*) > 1;
explain:
  vi: |
    Chặn từ gốc bằng chỉ mục duy nhất trên biểu thức: `CREATE UNIQUE INDEX ON users (lower(email))`, hoặc kiểu `citext`. Gộp tài khoản cũ cần chuyển ví, đơn sang id được giữ trước khi xoá.
  en: |
    Prevent it with a unique expression index: `CREATE UNIQUE INDEX ON users (lower(email))`, or the `citext` type. Merging old accounts means moving wallets and orders to the surviving id before deleting.
---
