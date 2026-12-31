---
order: 40
difficulty: hard
minutes: 14
access: pro
kind: fix
orderMatters: false
tables: [orders, order_items, wallets, transactions]
title:
  vi: "Sửa SQL của AI: cộng hai bảng, cả hai số đều sai"
  en: "Fix the AI's SQL: two sums in one query, both wrong"
prompt:
  vi: |
    Báo cáo cần, với mỗi khách có đơn `paid`, tổng tiền mua hàng và tổng phí ví đã trả.

    **Yêu cầu**

    Phí là giao dịch `fee` **thành công** của ví `VND`; khách không có phí thì ghi 0. Truy vấn của AI bên dưới chạy được nhưng nhiều người ra số lớn gấp mấy lần; sửa lại.

    **Đầu ra**

    - Cột: `user_id`, `spent`, `fees`.
  en: |
    The report needs, for each customer with `paid` orders, the total spent and the total wallet fees paid.

    **Task**

    Fees are **successful** `fee` transactions of the `VND` wallet; use 0 for customers without any. The AI's query below runs, but many people get numbers several times too large; fix it.

    **Output**

    - Columns: `user_id`, `spent`, `fees`.
hints:
  - vi: "Một khách có 3 món hàng và 2 lần trả phí thì sau khi join thành 6 dòng. Mỗi món bị cộng 2 lần, mỗi khoản phí bị cộng 3 lần."
    en: "A customer with 3 items and 2 fees becomes 6 rows after the joins. Each item is added twice and each fee three times."
  - vi: "Tính từng tổng trong CTE riêng, mỗi CTE ra một dòng cho mỗi khách, rồi mới ghép."
    en: "Compute each sum in its own CTE, one row per customer in each, then join them."
  - vi: "Ghép bằng `LEFT JOIN` và `COALESCE(…, 0)` để giữ khách không có phí."
    en: "Join with `LEFT JOIN` and `COALESCE(…, 0)` to keep customers without fees."
buggy: |
  -- AI: "total spent and total wallet fees per customer"
  SELECT o.user_id,
         SUM(i.quantity * i.unit_price) AS spent,
         COALESCE(SUM(t.amount), 0) AS fees
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  LEFT JOIN wallets w ON w.user_id = o.user_id AND w.currency = 'VND'
  LEFT JOIN transactions t ON t.wallet_id = w.id AND t.type = 'fee' AND t.status = 'success'
  WHERE o.status = 'paid'
  GROUP BY o.user_id;
solution: |
  WITH spent AS (
    SELECT o.user_id, SUM(i.quantity * i.unit_price) AS spent
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE o.status = 'paid'
    GROUP BY o.user_id
  ), fees AS (
    SELECT w.user_id, SUM(t.amount) AS fees
    FROM wallets w
    JOIN transactions t ON t.wallet_id = w.id
    WHERE w.currency = 'VND' AND t.type = 'fee' AND t.status = 'success'
    GROUP BY w.user_id
  )
  SELECT s.user_id, s.spent, COALESCE(f.fees, 0) AS fees
  FROM spent s
  LEFT JOIN fees f ON f.user_id = s.user_id;
explain:
  vi: |
    Join hai bảng "nhiều" vào cùng một bảng "một" thì các dòng nhân với nhau. `DISTINCT` chỉ cứu được phép đếm; với phép cộng thì nó bỏ luôn những khoản thật sự bằng nhau, như phí nào cũng là 1.50. Cứ gộp trước, join sau. AI rất hay viết sai chỗ này vì câu SQL đọc lên nghe hợp lý và không báo lỗi.
  en: |
    Joining two "many" tables to the same "one" table multiplies their rows. `DISTINCT` can only save a count; for a sum it also removes amounts that are really equal, and every fee here is 1.50. Aggregate first, join after. AI gets this wrong a lot because the query reads well and raises no error.
mistakes:
  - sql: "@buggy"
    why:
      vi: "Khách 13 ra 5705.80 và 15.00, đúng là 2852.90 và 3.00. Khách này có 5 món hàng và 2 lần trả phí, join xong thành 10 dòng: món nào cũng bị cộng 2 lần, phí nào cũng bị cộng 5 lần."
      en: "Customer 13 shows 5705.80 and 15.00 instead of 2852.90 and 3.00. They have 5 items and 2 fees, which become 10 rows after the joins: every item is added twice and every fee five times."
  - sql: |
      SELECT o.user_id,
             SUM(DISTINCT i.quantity * i.unit_price) AS spent,
             COALESCE(SUM(DISTINCT t.amount), 0) AS fees
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      LEFT JOIN wallets w ON w.user_id = o.user_id AND w.currency = 'VND'
      LEFT JOIN transactions t ON t.wallet_id = w.id AND t.type = 'fee' AND t.status = 'success'
      WHERE o.status = 'paid'
      GROUP BY o.user_id;
    why:
      vi: "Khách 12 và 13 ra phí 1.50 thay vì 3.00. Hai lần trả phí đều là 1.50, và `SUM(DISTINCT …)` coi hai khoản bằng nhau là một."
      en: "Customers 12 and 13 show fees of 1.50 instead of 3.00. Both of their fees are 1.50, and `SUM(DISTINCT …)` treats two equal amounts as one."
  - sql: |
      WITH spent AS (
        SELECT o.user_id, SUM(i.quantity * i.unit_price) AS spent
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid'
        GROUP BY o.user_id
      ), fees AS (
        SELECT w.user_id, SUM(t.amount) AS fees
        FROM wallets w
        JOIN transactions t ON t.wallet_id = w.id
        WHERE w.currency = 'VND' AND t.type = 'fee' AND t.status = 'success'
        GROUP BY w.user_id
      )
      SELECT s.user_id, s.spent, f.fees
      FROM spent s
      JOIN fees f ON f.user_id = s.user_id;
    why:
      vi: "Chỉ còn 18 khách thay vì 34. `JOIN` với CTE phí bỏ mọi khách chưa trả phí lần nào; họ phải hiện với số 0."
      en: "Only 18 customers are left instead of 34. The `JOIN` with the fees CTE drops everyone who never paid a fee; they should appear with 0."
---
