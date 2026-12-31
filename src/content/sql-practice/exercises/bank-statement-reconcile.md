---
order: 29
difficulty: hard
minutes: 18
access: pro_only
kind: write
orderMatters: false
tables: [orders, order_items, bank_lines]
title:
  vi: "Đối soát đơn hàng với sao kê ngân hàng"
  en: "Reconcile orders with the bank statement"
prompt:
  vi: |
    Cuối tháng, kế toán so các đơn đã thanh toán với sao kê ngân hàng (`bank_lines`). `order_ref` là mã đơn khách tự gõ khi chuyển khoản, nên có thể sai, và một đơn có thể được chuyển làm nhiều lần.

    **Yêu cầu**

    Chỉ xét đơn `paid` tạo từ `2026-10-01`. Tìm mọi chỗ lệch giữa hai bên:

    - `no_money`: có đơn, không có tiền.
    - `no_order`: có tiền, không có đơn nào như vậy.
    - `wrong_amount`: có cả hai nhưng tổng tiền khác nhau.

    **Đầu ra**

    - Cột: `order_id` (mã đơn, lấy từ bên nào có), `order_total`, `bank_total`, `issue`. Bên nào không có thì để NULL.
  en: |
    At month end, accounting compares paid orders with the bank statement (`bank_lines`). `order_ref` is the order number the customer typed in the transfer, so it can be wrong, and one order can be paid in several transfers.

    **Task**

    Look only at `paid` orders created from `2026-10-01`. Find every difference between the two sides:

    - `no_money`: there is an order but no money.
    - `no_order`: there is money but no such order.
    - `wrong_amount`: both exist but the totals differ.

    **Output**

    - Columns: `order_id` (the order number, from whichever side has it), `order_total`, `bank_total`, `issue`. Leave the missing side NULL.
hints:
  - vi: "Gộp mỗi bên về một dòng cho mỗi đơn trước: tổng `order_items` theo đơn, tổng `bank_lines` theo `order_ref`."
    en: "Bring each side down to one row per order first: sum `order_items` per order, and `bank_lines` per `order_ref`."
  - vi: "`LEFT JOIN` chỉ thấy lệch từ một phía. `FULL JOIN` giữ dòng của cả hai bên."
    en: "`LEFT JOIN` sees differences from one side only. `FULL JOIN` keeps rows from both."
  - vi: "So sánh bằng `IS DISTINCT FROM`, vì một bên có thể là NULL."
    en: "Compare with `IS DISTINCT FROM`, because one side can be NULL."
solution: |
  WITH bills AS (
    SELECT o.id, SUM(i.quantity * i.unit_price) AS total
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE o.status = 'paid' AND o.created_at >= '2026-10-01'
    GROUP BY o.id
  ), money AS (
    SELECT order_ref, SUM(amount) AS total
    FROM bank_lines
    GROUP BY order_ref
  )
  SELECT COALESCE(b.id, m.order_ref) AS order_id, b.total AS order_total, m.total AS bank_total,
         CASE WHEN m.order_ref IS NULL THEN 'no_money'
              WHEN b.id IS NULL THEN 'no_order'
              ELSE 'wrong_amount' END AS issue
  FROM bills b
  FULL JOIN money m ON m.order_ref = b.id
  WHERE b.total IS DISTINCT FROM m.total;
explain:
  vi: |
    Đối soát hai nguồn luôn cần ba câu trả lời: thiếu bên này, thiếu bên kia, và lệch số. `FULL JOIN` cho cả ba trong một lần đọc. Đơn 61 bị chuyển hai lần nên tiền gấp đôi; đơn 63 đã huỷ mà khách vẫn trả. Hai trường hợp này phải hoàn tiền, và chỉ nhìn từ phía đơn hàng thì không thấy đơn 63.
  en: |
    Reconciling two sources always asks three things: missing here, missing there, and different amounts. `FULL JOIN` answers all three in one pass. Order 61 was transferred twice, so the money is doubled; order 63 was cancelled but the customer still paid. Both need a refund, and order 63 is invisible if you only look from the order side.
mistakes:
  - sql: |
      WITH bills AS (
        SELECT o.id, SUM(i.quantity * i.unit_price) AS total
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid' AND o.created_at >= '2026-10-01'
        GROUP BY o.id
      ), money AS (
        SELECT order_ref, SUM(amount) AS total
        FROM bank_lines
        GROUP BY order_ref
      )
      SELECT b.id AS order_id, b.total AS order_total, m.total AS bank_total,
             CASE WHEN m.order_ref IS NULL THEN 'no_money' ELSE 'wrong_amount' END AS issue
      FROM bills b
      LEFT JOIN money m ON m.order_ref = b.id
      WHERE b.total IS DISTINCT FROM m.total;
    why:
      vi: "Thiếu hai dòng `no_order` là 58 và 63. `LEFT JOIN` đi từ đơn hàng, nên khoản tiền không khớp đơn nào thì không có chỗ để hiện ra."
      en: "The two `no_order` rows, 58 and 63, are missing. `LEFT JOIN` starts from the orders, so money that matches no order has nowhere to appear."
  - sql: |
      WITH bills AS (
        SELECT o.id, SUM(i.quantity * i.unit_price) AS total
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid' AND o.created_at >= '2026-10-01'
        GROUP BY o.id
      )
      SELECT COALESCE(b.id, m.order_ref) AS order_id, b.total AS order_total, m.amount AS bank_total,
             CASE WHEN m.order_ref IS NULL THEN 'no_money'
                  WHEN b.id IS NULL THEN 'no_order'
                  ELSE 'wrong_amount' END AS issue
      FROM bills b
      FULL JOIN bank_lines m ON m.order_ref = b.id
      WHERE b.total IS DISTINCT FROM m.amount;
    why:
      vi: "Đơn 65 bị báo lệch hai lần dù 195.50 và 20.00 cộng lại vừa đủ, còn đơn 61 bị chuyển hai lần thì lại không thấy. Phải cộng các lần chuyển của một đơn trước khi so."
      en: "Order 65 is reported twice although 195.50 and 20.00 add up, while order 61, transferred twice, is not reported at all. Add up the transfers of an order before comparing."
  - sql: |
      WITH bills AS (
        SELECT o.id, SUM(i.quantity * i.unit_price) AS total
        FROM orders o
        JOIN order_items i ON i.order_id = o.id
        WHERE o.status = 'paid' AND o.created_at >= '2026-10-01'
        GROUP BY o.id
      ), money AS (
        SELECT order_ref, SUM(amount) AS total
        FROM bank_lines
        GROUP BY order_ref
      )
      SELECT COALESCE(b.id, m.order_ref) AS order_id, b.total AS order_total, m.total AS bank_total,
             CASE WHEN m.order_ref IS NULL THEN 'no_money'
                  WHEN b.id IS NULL THEN 'no_order'
                  ELSE 'wrong_amount' END AS issue
      FROM bills b
      FULL JOIN money m ON m.order_ref = b.id
      WHERE b.total <> m.total;
    why:
      vi: "Chỉ còn hai dòng `wrong_amount`. Khi một bên là NULL thì `<>` ra UNKNOWN, nên `WHERE` bỏ hết các dòng `no_money` và `no_order`."
      en: "Only the two `wrong_amount` rows are left. When one side is NULL, `<>` gives UNKNOWN, so `WHERE` drops every `no_money` and `no_order` row."
---
