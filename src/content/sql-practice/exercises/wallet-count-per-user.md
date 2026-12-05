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
---
