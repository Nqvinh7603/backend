---
order: 2
difficulty: medium
minutes: 10
access: free
kind: write
orderMatters: false
tables: [users, wallets, transactions]
title:
  vi: Tổng nạp tiền thành công của từng người
  en: Successful deposits per user
prompt:
  vi: |
    Báo cáo nạp tiền phải liệt kê đủ mọi người dùng, kể cả người chưa nạp đồng nào.

    **Yêu cầu**

    Với **mọi** người dùng, tính tổng số tiền nạp (`type = 'deposit'`) **thành công** (`status = 'success'`) trên tất cả ví của họ. Người chưa nạp có tổng là 0.

    **Đầu ra**

    - Cột: `user_id`, `total_deposit`.
  en: |
    The deposit report must list every user, including those who never deposited anything.

    **Task**

    For **every** user, sum the **successful** (`status = 'success'`) deposits (`type = 'deposit'`) across all their wallets. Users who never deposited get 0.

    **Output**

    - Columns: `user_id`, `total_deposit`.
hints:
  - vi: "Bạn cần hai `LEFT JOIN`: users → wallets → transactions."
    en: "You need two `LEFT JOIN`s: users → wallets → transactions."
  - vi: "Điều kiện lọc bảng bên phải đặt ở `WHERE` sẽ loại các dòng NULL, biến `LEFT JOIN` thành `INNER JOIN`. Đưa nó vào `ON`."
    en: "A filter on the right table in `WHERE` removes the NULL rows and turns the `LEFT JOIN` into an inner join. Move it into `ON`."
  - vi: "`SUM` trên toàn NULL ra NULL: bọc bằng `COALESCE(…, 0)`."
    en: "`SUM` over only NULLs is NULL: wrap it in `COALESCE(…, 0)`."
solution: |
  SELECT u.id AS user_id, COALESCE(SUM(t.amount), 0) AS total_deposit
  FROM users u
  LEFT JOIN wallets w ON w.user_id = u.id
  LEFT JOIN transactions t ON t.wallet_id = w.id AND t.type = 'deposit' AND t.status = 'success'
  GROUP BY u.id;
explain:
  vi: |
    Đặt `t.type = 'deposit'` trong `WHERE` thì người không có giao dịch nạp (cột `t.*` là NULL) bị lọc mất. Điều kiện của bảng bên phải thuộc về `ON`; `COALESCE` đổi NULL thành 0.
  en: |
    With `t.type = 'deposit'` in `WHERE`, users with no deposit (their `t.*` columns are NULL) are filtered out. Conditions on the right table belong in `ON`; `COALESCE` turns NULL into 0.
---
