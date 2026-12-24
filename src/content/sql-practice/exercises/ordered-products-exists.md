---
order: 5
difficulty: easy
minutes: 6
access: free
kind: write
orderMatters: false
tables: [products, orders, order_items, users]
title:
  vi: Sản phẩm khách Singapore đã mua (EXISTS thay vì JOIN)
  en: Products bought by customers in Singapore (EXISTS instead of JOIN)
prompt:
  vi: |
    Đội nhập hàng cần biết sản phẩm nào đã bán được cho khách ở Singapore.

    **Yêu cầu**

    Liệt kê các sản phẩm xuất hiện trong **ít nhất một** đơn đã thanh toán (`orders.status = 'paid'`) của người dùng ở Singapore (`users.country = 'SG'`). Mỗi sản phẩm **một dòng**.

    **Đầu ra**

    - Cột: `product_id`, `name`.
  en: |
    Purchasing needs to know which products have sold to customers in Singapore.

    **Task**

    List the products that appear in **at least one** paid order (`orders.status = 'paid'`) placed by a user in Singapore (`users.country = 'SG'`). **One row** per product.

    **Output**

    - Columns: `product_id`, `name`.
hints:
  - vi: "`JOIN` sang `order_items` nhân số dòng sản phẩm theo số dòng đơn. Bạn chỉ cần biết \"có hay không\"."
    en: "Joining `order_items` repeats a product once per order line. You only need to know whether one exists."
  - vi: "`WHERE EXISTS (SELECT 1 FROM order_items i JOIN orders o ON … JOIN users u ON … WHERE i.product_id = p.id AND …)`"
    en: "`WHERE EXISTS (SELECT 1 FROM order_items i JOIN orders o ON … JOIN users u ON … WHERE i.product_id = p.id AND …)`"
solution: |
  SELECT p.id AS product_id, p.name
  FROM products p
  WHERE EXISTS (
    SELECT 1
    FROM order_items i
    JOIN orders o ON o.id = i.order_id
    JOIN users u ON u.id = o.user_id
    WHERE i.product_id = p.id AND o.status = 'paid' AND u.country = 'SG'
  );
explain:
  vi: |
    Semi-join (`EXISTS` hoặc `IN`) trả mỗi sản phẩm một lần và dừng ở dòng khớp đầu tiên. Viết bằng `JOIN` thì Power bank hiện hai lần (hai đơn); `JOIN` + `DISTINCT` cũng ra đúng nhưng phải sinh hết các dòng trùng rồi mới bỏ.
  en: |
    A semi-join (`EXISTS` or `IN`) returns each product once and stops at the first match. With a `JOIN`, Power bank shows up twice (two orders); `JOIN` + `DISTINCT` also works but builds all the duplicates before removing them.
mistakes:
  - sql: |
      SELECT p.id AS product_id, p.name
      FROM products p
      JOIN order_items i ON i.product_id = p.id
      JOIN orders o ON o.id = i.order_id
      JOIN users u ON u.id = o.user_id
      WHERE o.status = 'paid' AND u.country = 'SG';
    why:
      vi: "Power bank hiện hai lần vì có trong hai đơn khớp điều kiện (33 và 53). `JOIN` trả một dòng cho mỗi dòng hàng, còn đề chỉ hỏi sản phẩm đã từng được mua hay chưa."
      en: "Power bank appears twice because it is in two matching orders (33 and 53). `JOIN` returns one row per order line, while the task only asks whether the product was ever bought."
  - sql: |
      SELECT p.id AS product_id, p.name
      FROM products p
      WHERE EXISTS (
        SELECT 1
        FROM order_items i
        JOIN orders o ON o.id = i.order_id
        JOIN users u ON u.id = o.user_id
        WHERE i.product_id = p.id AND u.country = 'SG'
      );
    why:
      vi: "Thừa iPhone 16 và Phone case. Khách Singapore có đặt hai món này, nhưng chỉ ở đơn 21 (`pending`) và đơn 72 (`cancelled`): truy vấn chưa xét `status` của đơn."
      en: "iPhone 16 and Phone case are extra. Customers in Singapore did order them, but only in order 21 (`pending`) and order 72 (`cancelled`): the query does not check the order's `status`."
  - sql: |
      SELECT p.id AS product_id, p.name
      FROM products p
      WHERE EXISTS (
        SELECT 1
        FROM order_items i
        JOIN orders o ON o.id = i.order_id
        JOIN users u ON u.id = o.user_id
        WHERE o.status = 'paid' AND u.country = 'SG'
      );
    why:
      vi: "Ra cả 25 sản phẩm. Subquery không nối với dòng ngoài thì `EXISTS` đúng cho mọi sản phẩm; thiếu điều kiện `country` cũng vậy, vì sản phẩm nào cũng đã có người mua."
      en: "All 25 products come back. If the subquery is not tied to the outer row, `EXISTS` is true for every product; the same happens without a `country` filter, since each one was bought by someone."
---
