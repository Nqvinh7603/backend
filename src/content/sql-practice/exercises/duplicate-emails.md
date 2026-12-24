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
    Cột `email` không có unique constraint, nên vài người đã đăng ký hai lần với email chỉ khác hoa thường.

    **Yêu cầu**

    Tìm các email (viết thường) có từ 2 tài khoản trở lên.

    **Đầu ra**

    - Cột: `email`, `accounts` (số tài khoản), `user_ids` (các id nối bằng dấu phẩy, tăng dần, ví dụ `7,31`).
  en: |
    `email` has no unique constraint, so a few people signed up twice with emails that differ only in case.

    **Task**

    Find the (lower-cased) emails with 2 or more accounts.

    **Output**

    - Columns: `email`, `accounts` (number of accounts), `user_ids` (ids joined by commas, ascending, e.g. `7,31`).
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
    Chặn từ gốc bằng unique index trên biểu thức: `CREATE UNIQUE INDEX ON users (lower(email))`, hoặc kiểu `citext`. Gộp tài khoản cũ cần chuyển ví, đơn sang id được giữ trước khi xoá.
  en: |
    Prevent it with a unique expression index: `CREATE UNIQUE INDEX ON users (lower(email))`, or the `citext` type. Merging old accounts means moving wallets and orders to the surviving id before deleting.
mistakes:
  - sql: |
      SELECT lower(email) AS email, COUNT(*) AS accounts, string_agg(id::text, ',' ORDER BY id) AS user_ids
      FROM users
      GROUP BY email
      HAVING COUNT(*) > 1;
    why:
      vi: "Ra 0 dòng. Hay gặp nhất: `GROUP BY email` gom theo cột gốc, nơi `HOA.LE@example.com` và `hoa.le@example.com` là hai giá trị khác nhau. Đặt alias `email` trong `SELECT` cũng không đổi điều đó."
      en: "0 rows. The usual cause: `GROUP BY email` uses the original column, where `HOA.LE@example.com` and `hoa.le@example.com` are different values. An alias named `email` in `SELECT` does not change that."
  - sql: |
      SELECT lower(email) AS email, COUNT(*) AS accounts, string_agg(id::text, ',' ORDER BY id::text) AS user_ids
      FROM users
      GROUP BY lower(email)
      HAVING COUNT(*) > 1;
    why:
      vi: "`binh.tran@example.com` ra `31,7` thay vì `7,31`. Id đang được sắp như chuỗi, nơi `3` đứng trước `7`: xem lại kiểu dữ liệu dùng để sắp trong `string_agg`."
      en: "`binh.tran@example.com` shows `31,7` instead of `7,31`. The ids are sorted as text, where `3` comes before `7`: check the type used for sorting inside `string_agg`."
  - sql: |
      SELECT lower(a.email) AS email, COUNT(*) AS accounts, string_agg(a.id::text, ',' ORDER BY a.id) AS user_ids
      FROM users a
      JOIN users b ON lower(b.email) = lower(a.email) AND b.id <> a.id
      GROUP BY lower(a.email);
    why:
      vi: "`hoa.le@example.com` ra 6 tài khoản thay vì 3, và id nào cũng lặp lại. Self-join ghép mỗi tài khoản với từng tài khoản trùng còn lại, nên 3 tài khoản thành 6 dòng trước khi đếm."
      en: "`hoa.le@example.com` shows 6 accounts instead of 3, and every id is repeated. The self-join pairs each account with every other duplicate, so 3 accounts become 6 rows before counting."
  - sql: |
      SELECT MIN(email) AS email, COUNT(*) AS accounts, string_agg(id::text, ',' ORDER BY id) AS user_ids
      FROM users
      GROUP BY lower(email)
      HAVING COUNT(*) > 1;
    why:
      vi: "Đúng nhóm, nhưng cột `email` còn chữ hoa: `Binh.Tran@example.com` và `HOA.LE@example.com`. `MIN(email)` lấy một giá trị gốc trong nhóm, không phải giá trị đã dùng để gom."
      en: "The groups are right, but `email` still has capitals: `Binh.Tran@example.com` and `HOA.LE@example.com`. `MIN(email)` picks one original value, not the value used for grouping."
---
