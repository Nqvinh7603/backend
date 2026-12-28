---
order: -18
difficulty: easy
minutes: 7
access: free
kind: write
orderMatters: true
tables: [products]
title:
  vi: Ba máy rẻ nhất còn bán
  en: The three cheapest devices on sale
prompt:
  vi: |
    Khách muốn mua điện thoại hoặc laptop, máy nào cũng được, miễn là rẻ và còn hàng.

    **Yêu cầu**

    Tìm 3 sản phẩm rẻ nhất **đang bán** (`active` là `true`) thuộc nhóm điện thoại (`category_id` là 2) hoặc laptop (`category_id` là 3).

    **Đầu ra**

    - Cột: `id`, `name`, `price`.
    - Giá thấp đứng trước. Hai sản phẩm cùng giá thì `id` nhỏ đứng trước.
    - Đúng 3 dòng.
  en: |
    A customer wants a phone or a laptop, either is fine, as long as it is cheap and still on sale.

    **Task**

    Find the 3 cheapest products **on sale** (`active` is `true`) that are phones (`category_id` 2) or laptops (`category_id` 3).

    **Output**

    - Columns: `id`, `name`, `price`.
    - Lowest price first. For equal prices, the smaller `id` first.
    - Exactly 3 rows.
hints:
  - vi: "Có ba việc: lọc bằng `WHERE`, xếp bằng `ORDER BY`, rồi cắt lấy 3 dòng bằng `LIMIT`."
    en: "There are three jobs: filter with `WHERE`, sort with `ORDER BY`, then keep 3 rows with `LIMIT`."
  - vi: "`AND` được tính trước `OR`. Đặt phần \"điện thoại hoặc laptop\" trong ngoặc tròn."
    en: "`AND` is worked out before `OR`. Put the \"phone or laptop\" part in parentheses."
  - vi: "`WHERE (category_id = 2 OR category_id = 3) AND active = true`, rồi `ORDER BY price, id`."
    en: "`WHERE (category_id = 2 OR category_id = 3) AND active = true`, then `ORDER BY price, id`."
solution: |
  SELECT id, name, price
  FROM products
  WHERE (category_id = 2 OR category_id = 3) AND active = true
  ORDER BY price, id
  LIMIT 3;
explain:
  vi: |
    Galaxy S25 và iPhone 16 cùng giá 899. Nếu chỉ `ORDER BY price`, PostgreSQL được quyền trả hai máy này theo thứ tự nào cũng được, và hôm sau có thể khác hôm nay. Thêm `id` vào cuối thì thứ tự cố định.

    `category_id IN (2, 3)` là cách viết gọn của hai điều kiện nối bằng `OR`, và không cần ngoặc.
  en: |
    Galaxy S25 and iPhone 16 both cost 899. With `ORDER BY price` alone, PostgreSQL may return the two in either order, and tomorrow may differ from today. Adding `id` at the end fixes the order.

    `category_id IN (2, 3)` is a shorter way to write the two conditions joined by `OR`, and it needs no parentheses.
mistakes:
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE category_id = 2 OR category_id = 3 AND active = true
      ORDER BY price, id
      LIMIT 3;
    why:
      vi: "`Nokia 3310` đã ngừng bán mà vẫn lọt vào. Không có ngoặc thì `AND` được tính trước, nên `active = true` chỉ áp dụng cho laptop."
      en: "`Nokia 3310` is no longer sold but still shows up. Without parentheses `AND` goes first, so `active = true` applies only to laptops."
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE category_id = 2 OR category_id = 3
      ORDER BY price, id
      LIMIT 3;
    why:
      vi: "Có `Nokia 3310` và `Chromebook`, hai máy đã ngừng bán. Còn thiếu điều kiện `active = true`."
      en: "`Nokia 3310` and `Chromebook` are in the list, and neither is sold any more. The condition `active = true` is missing."
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE (category_id = 2 OR category_id = 3) AND active = true
      ORDER BY price DESC, id
      LIMIT 3;
    why:
      vi: "Đây là 3 máy đắt nhất. `DESC` xếp từ cao xuống thấp; muốn thấp đứng trước thì bỏ nó đi."
      en: "These are the 3 most expensive devices. `DESC` sorts from high to low; leave it out to put the lowest first."
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE (category_id = 2 OR category_id = 3) AND active = true
      ORDER BY price, id;
    why:
      vi: "Lọc và xếp đã đúng, nhưng ra 5 dòng. Thêm `LIMIT 3` ở cuối."
      en: "The filter and the order are right, but there are 5 rows. Add `LIMIT 3` at the end."
---
