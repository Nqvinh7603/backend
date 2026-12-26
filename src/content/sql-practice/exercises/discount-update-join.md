---
order: 24
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: false
tables: [products, categories]
title:
  vi: "Giảm giá theo danh mục cha bằng UPDATE có JOIN"
  en: "Discount by parent category with UPDATE and a join"
prompt:
  vi: |
    Tuần này giảm 15% cho mọi sản phẩm đang bán thuộc các danh mục con của Electronics (`categories.id = 1`).

    **Yêu cầu**

    Viết một câu `UPDATE` giảm `price` 15%, làm tròn 2 chữ số thập phân. Chỉ áp dụng cho sản phẩm `active` có danh mục với `parent_id = 1`. Sản phẩm nằm thẳng trong Electronics thì giữ giá.

    Sau đó `SELECT` **toàn bộ** bảng `products` để kiểm: câu `SELECT` cuối cùng được chấm.

    **Đầu ra**

    - Cột: `id`, `name`, `price`, đủ 25 sản phẩm.
  en: |
    This week every active product in a child category of Electronics (`categories.id = 1`) is 15% off.

    **Task**

    Write one `UPDATE` that lowers `price` by 15%, rounded to 2 decimals. Apply it only to `active` products whose category has `parent_id = 1`. Products placed directly in Electronics keep their price.

    Then `SELECT` the **whole** `products` table to check it: the last `SELECT` is what gets graded.

    **Output**

    - Columns: `id`, `name`, `price`, for all 25 products.
hints:
  - vi: "Trước khi sửa, viết `SELECT` với cùng điều kiện để xem những dòng nào sẽ bị đổi."
    en: "Before changing anything, write a `SELECT` with the same conditions to see which rows would change."
  - vi: "Trong PostgreSQL, `UPDATE products p SET … FROM categories c WHERE …` ghép thêm một bảng. Điều kiện ghép nằm trong `WHERE`."
    en: "In PostgreSQL, `UPDATE products p SET … FROM categories c WHERE …` brings in another table. The join condition goes in `WHERE`."
  - vi: "Cần đủ ba điều kiện: `c.id = p.category_id`, `c.parent_id = 1`, `p.active`. Giá mới là `ROUND(p.price * 0.85, 2)`."
    en: "You need three conditions: `c.id = p.category_id`, `c.parent_id = 1` and `p.active`. The new price is `ROUND(p.price * 0.85, 2)`."
solution: |
  UPDATE products p
  SET price = ROUND(p.price * 0.85, 2)
  FROM categories c
  WHERE c.id = p.category_id
    AND c.parent_id = 1
    AND p.active;

  SELECT id, name, price FROM products;
explain:
  vi: |
    `UPDATE … FROM` không có `ON`: quên điều kiện ghép thì mọi sản phẩm đều ghép được với một danh mục nào đó và đều bị sửa, không có lỗi nào báo. Trên production, chạy trong transaction và xem số dòng bị sửa trước khi `COMMIT`.
  en: |
    `UPDATE … FROM` has no `ON`: forget the join condition and every product matches some category and gets changed, with no error at all. In production, run it in a transaction and check the row count before `COMMIT`.
mistakes:
  - sql: |
      UPDATE products p
      SET price = ROUND(p.price * 0.85, 2)
      FROM categories c
      WHERE c.parent_id = 1
        AND p.active;

      SELECT id, name, price FROM products;
    why:
      vi: "Rice cooker còn 75.65 dù không thuộc Electronics. Thiếu `c.id = p.category_id`, nên mọi sản phẩm đang bán đều ghép được với một danh mục con."
      en: "Rice cooker drops to 75.65 although it is not in Electronics. Without `c.id = p.category_id`, every active product matches some child category."
  - sql: |
      UPDATE products p
      SET price = ROUND(p.price * 0.85, 2)
      FROM categories c
      WHERE c.id = p.category_id
        AND c.parent_id = 1;

      SELECT id, name, price FROM products;
    why:
      vi: "Nokia 3310 và Chromebook cũng bị giảm giá, dù đã ngừng bán. Truy vấn chưa kiểm `active`."
      en: "Nokia 3310 and Chromebook are discounted too, although they are no longer sold. The query does not check `active`."
  - sql: |
      UPDATE products p
      SET price = ROUND(p.price * 0.85, 2)
      FROM categories c
      WHERE c.id = p.category_id
        AND (c.id = 1 OR c.parent_id = 1)
        AND p.active;

      SELECT id, name, price FROM products;
    why:
      vi: "Smart watch còn 211.65 thay vì 249. Nó nằm thẳng trong Electronics; đề chỉ giảm giá ở các danh mục con."
      en: "Smart watch drops to 211.65 instead of staying at 249. It sits directly in Electronics; only the child categories are discounted."
  - sql: |
      UPDATE products p
      SET price = ROUND(p.price * 0.85, 2)
      FROM categories c
      WHERE c.id = p.category_id
        AND c.id = 1
        AND p.active;

      SELECT id, name, price FROM products;
    why:
      vi: "Chỉ Smart watch bị đổi giá, còn điện thoại và laptop giữ nguyên. `c.id = 1` là chính Electronics; danh mục con là những dòng có `parent_id = 1`."
      en: "Only Smart watch changes, while phones and laptops keep their price. `c.id = 1` is Electronics itself; its children are the rows with `parent_id = 1`."
---
