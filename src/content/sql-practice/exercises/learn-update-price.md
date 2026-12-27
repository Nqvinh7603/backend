---
order: -16
difficulty: easy
minutes: 7
access: free
kind: write
orderMatters: false
tables: [products]
title:
  vi: Giảm giá phụ kiện 10%
  en: 10% off accessories
prompt:
  vi: |
    Cuối tuần này cửa hàng giảm 10% cho phụ kiện, là các sản phẩm có `category_id` bằng 4. Nhóm khác giữ nguyên giá.

    **Yêu cầu**

    Đổi giá của phụ kiện thành 90% giá đang có. Sau đó `SELECT` **toàn bộ** bảng `products`: câu `SELECT` cuối cùng được chấm.

    **Đầu ra**

    - Cột: `id`, `name`, `price`, đủ 25 sản phẩm.
  en: |
    This weekend the shop takes 10% off accessories, the products whose `category_id` is 4. Other prices stay the same.

    **Task**

    Change the price of every accessory to 90% of its current price. Then `SELECT` the **whole** `products` table: the last `SELECT` is what gets graded.

    **Output**

    - Columns: `id`, `name`, `price`, for all 25 products.
hints:
  - vi: "Chạy `SELECT id, name, price FROM products WHERE category_id = 4;` trước, để thấy đúng 5 dòng sắp bị sửa."
    en: "First run `SELECT id, name, price FROM products WHERE category_id = 4;` to see exactly the 5 rows you are about to change."
  - vi: "Bên phải dấu `=` của `SET`, tên cột mang giá trị cũ. Vì vậy viết được `price * 0.9`."
    en: "To the right of `=` in `SET`, the column name means the old value, so you can write `price * 0.9`."
  - vi: "`UPDATE products SET price = price * 0.9 WHERE …;`"
    en: "`UPDATE products SET price = price * 0.9 WHERE …;`"
solution: |
  UPDATE products
  SET price = price * 0.9
  WHERE category_id = 4;

  SELECT id, name, price
  FROM products;
explain:
  vi: |
    Một câu `UPDATE` sửa cả 5 dòng, mỗi dòng tính từ giá cũ của chính nó. Chạy câu này hai lần thì giá giảm hai lần, còn 81%. Vì thế trước khi chạy lại một câu `UPDATE` kiểu này, hãy `SELECT` để xem nó đã chạy chưa.
  en: |
    One `UPDATE` changes all 5 rows, each from its own old price. Run it twice and the discount applies twice, leaving 81%. So before running an `UPDATE` like this again, `SELECT` to see whether it has already run.
mistakes:
  - sql: |
      UPDATE products SET price = price * 0.9;

      SELECT id, name, price FROM products;
    why:
      vi: "Cả 25 sản phẩm đều bị giảm giá. `UPDATE` không có `WHERE` thì sửa mọi dòng của bảng."
      en: "All 25 products got the discount. An `UPDATE` without `WHERE` changes every row of the table."
  - sql: |
      UPDATE products SET price = price * 0.1 WHERE category_id = 4;

      SELECT id, name, price FROM products;
    why:
      vi: "`Charger 65W` còn 3.90: bạn đã giữ lại 10% thay vì giảm 10%. Giảm 10% nghĩa là còn 90%, tức nhân với `0.9`."
      en: "`Charger 65W` is down to 3.90: you kept 10% instead of taking 10% off. After a 10% discount 90% is left, so multiply by `0.9`."
  - sql: |
      UPDATE products SET price = price - 10 WHERE category_id = 4;

      SELECT id, name, price FROM products;
    why:
      vi: "`USB-C cable` có giá âm. Bạn đang trừ 10 đơn vị tiền ở mỗi sản phẩm, còn đề giảm 10 phần trăm."
      en: "`USB-C cable` has a negative price. You are subtracting 10 units of money from each product; the task asks for 10 percent."
  - sql: |
      SELECT id, name, price * 0.9 AS price FROM products WHERE category_id = 4;
    why:
      vi: "Câu này chỉ tính giá mới rồi in ra, bảng chưa đổi gì, và mới có 5 dòng. Cần một câu `UPDATE` trước, rồi `SELECT` cả bảng."
      en: "This only works out the new prices and prints them; the table has not changed, and there are just 5 rows. You need an `UPDATE` first, then a `SELECT` of the whole table."
---
