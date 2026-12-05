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
---
