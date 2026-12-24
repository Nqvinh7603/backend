---
order: 1
difficulty: easy
minutes: 6
access: free
kind: write
orderMatters: false
tables: [users, wallets]
title:
  vi: Mỗi người dùng có mấy ví
  en: Wallets per user
prompt:
  vi: |
    Trang quản trị cần số ví của từng người dùng, kể cả người chưa mở ví nào.

    **Yêu cầu**

    Liệt kê **mọi** người dùng kèm số ví họ có; người chưa có ví thì số ví là 0.

    **Đầu ra**

    - Cột: `user_id`, `email`, `wallet_count`.
  en: |
    The admin page needs each user's wallet count, including users who never opened one.

    **Task**

    List **every** user with the number of wallets they own; users with no wallet get 0.

    **Output**

    - Columns: `user_id`, `email`, `wallet_count`.
hints:
  - vi: "`JOIN` thường bỏ mất người không có ví. Loại JOIN nào giữ lại mọi dòng bên trái?"
    en: "A plain `JOIN` drops users with no wallet. Which join keeps every row on the left?"
  - vi: "`COUNT(*)` đếm cả dòng NULL do `LEFT JOIN` sinh ra, nên người không có ví thành 1. Đếm một cột của bảng bên phải."
    en: "`COUNT(*)` also counts the NULL row a `LEFT JOIN` adds, so a user with no wallet gets 1. Count a column from the right table."
  - vi: "`SELECT u.id AS user_id, u.email, COUNT(w.id) AS wallet_count FROM users u LEFT JOIN wallets w ON … GROUP BY u.id, u.email`"
    en: "`SELECT u.id AS user_id, u.email, COUNT(w.id) AS wallet_count FROM users u LEFT JOIN wallets w ON … GROUP BY u.id, u.email`"
solution: |
  SELECT u.id AS user_id, u.email, COUNT(w.id) AS wallet_count
  FROM users u
  LEFT JOIN wallets w ON w.user_id = u.id
  GROUP BY u.id, u.email;
explain:
  vi: |
    `LEFT JOIN` giữ mọi người dùng; người không có ví nhận một dòng với cột của `wallets` là NULL. `COUNT(w.id)` bỏ qua NULL nên ra 0, còn `COUNT(*)` sẽ ra 1.
  en: |
    `LEFT JOIN` keeps every user; a user with no wallet gets one row whose `wallets` columns are NULL. `COUNT(w.id)` skips NULLs and returns 0, while `COUNT(*)` would return 1.
mistakes:
  - sql: |
      SELECT u.id AS user_id, u.email, COUNT(*) AS wallet_count
      FROM users u
      LEFT JOIN wallets w ON w.user_id = u.id
      GROUP BY u.id, u.email;
    why:
      vi: "Người dùng 37–40 chưa có ví nhưng ra 1 thay vì 0. `LEFT JOIN` vẫn trả cho mỗi người một dòng với các cột ví là NULL; `COUNT(*)`, hay đếm một cột của `users`, đều tính cả dòng đó."
      en: "Users 37–40 have no wallet but show 1 instead of 0. `LEFT JOIN` still returns one row for each, with NULL wallet columns; `COUNT(*)`, or counting a `users` column, includes that row."
  - sql: |
      SELECT u.id AS user_id, u.email, COUNT(w.id) AS wallet_count
      FROM users u
      JOIN wallets w ON w.user_id = u.id
      GROUP BY u.id, u.email;
    why:
      vi: "Thiếu người dùng 37–40, những người chưa có ví. Phép JOIN này chỉ giữ người có ít nhất một ví khớp: xem lại loại JOIN và bảng đứng bên trái."
      en: "Users 37–40, who have no wallet, are missing. This join keeps only users with at least one matching wallet: check the join type and which table is on the left."
  - sql: |
      SELECT u.id AS user_id, u.email, c.wallet_count
      FROM users u
      LEFT JOIN (
        SELECT user_id, COUNT(*) AS wallet_count
        FROM wallets
        GROUP BY user_id
      ) c ON c.user_id = u.id;
    why:
      vi: "Người dùng 37–40 ra NULL thay vì 0. Subquery đếm ví không có dòng nào cho họ nên `LEFT JOIN` điền NULL, và cột `wallet_count` trong `SELECT` giữ nguyên giá trị đó."
      en: "Users 37–40 show NULL instead of 0. The subquery that counts wallets has no row for them, so `LEFT JOIN` fills in NULL, and `wallet_count` in `SELECT` passes it through."
  - sql: |
      SELECT u.id AS user_id, u.email, COUNT(w.id) AS wallet_count
      FROM users u
      LEFT JOIN wallets w ON w.id = u.id
      GROUP BY u.id, u.email;
    why:
      vi: "9 người có hai ví (4, 8, 12, … 36) chỉ ra 1: ví USD của họ không được tính. Xem lại `ON` có đang so id của ví với id người dùng, hay `COUNT(DISTINCT …)` đang đếm người thay vì đếm ví."
      en: "The 9 users with two wallets (4, 8, 12, … 36) show 1: their USD wallet is not counted. Check whether `ON` compares the wallet id with the user id, or `COUNT(DISTINCT …)` counts users, not wallets."
---
