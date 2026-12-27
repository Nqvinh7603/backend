---
order: -15
difficulty: easy
minutes: 7
access: free
kind: write
orderMatters: false
tables: [products, categories]
title:
  vi: Sản phẩm kèm tên nhóm hàng
  en: Products with their category name
prompt:
  vi: |
    Bảng `products` chỉ giữ số `category_id`. Người xem trang web cần thấy tên nhóm, và tên đó nằm ở bảng `categories`.

    **Yêu cầu**

    Liệt kê các sản phẩm đã xếp nhóm, kèm tên nhóm của chúng. Sản phẩm chưa xếp nhóm thì bỏ qua.

    **Đầu ra**

    - Cột: `product_name`, `category_name`.
    - 23 dòng, thứ tự nào cũng được.
  en: |
    The `products` table stores only a number, `category_id`. People on the website need the category's name, which lives in the `categories` table.

    **Task**

    List the products that have a category, with that category's name. Skip products with no category.

    **Output**

    - Columns: `product_name`, `category_name`.
    - 23 rows, in any order.
hints:
  - vi: "Cột nào của `products` giữ `id` của một dòng bên `categories`? Đó là hai cột cần so trong `ON`."
    en: "Which column of `products` holds the `id` of a row in `categories`? Those are the two columns to compare in `ON`."
  - vi: "Hai bảng đều có cột `name`, nên phải ghi rõ của bảng nào: `p.name`, `c.name`. Đặt tên mới bằng `AS`."
    en: "Both tables have a `name` column, so say which one you mean: `p.name`, `c.name`. Rename them with `AS`."
  - vi: "`FROM products p JOIN categories c ON c.id = p.category_id`"
    en: "`FROM products p JOIN categories c ON c.id = p.category_id`"
solution: |
  SELECT p.name AS product_name, c.name AS category_name
  FROM products p
  JOIN categories c ON c.id = p.category_id;
explain:
  vi: |
    Với mỗi sản phẩm, PostgreSQL tìm nhóm có `id` bằng `category_id` rồi ghép hai dòng thành một. `Mystery box` và `Gift card 50` chưa có nhóm nên không ghép được với dòng nào, và biến mất khỏi kết quả. Nhóm `Toys` chưa có sản phẩm nên cũng không xuất hiện.
  en: |
    For each product, PostgreSQL finds the category whose `id` equals `category_id` and glues the two rows into one. `Mystery box` and `Gift card 50` have no category, match nothing, and disappear from the result. `Toys` has no products, so it does not appear either.
mistakes:
  - sql: |
      SELECT p.name AS product_name, c.name AS category_name
      FROM products p
      JOIN categories c ON c.id = p.id;
    why:
      vi: "Chỉ có 8 dòng và tên nhóm sai: `Pixel 9` thành `Electronics`. Bạn đang so `id` của nhóm với `id` của sản phẩm, hai con số không liên quan. Cột trỏ sang nhóm là `category_id`."
      en: "Only 8 rows, with wrong names: `Pixel 9` became `Electronics`. You compare the category's `id` with the product's `id`, two unrelated numbers. The column that points to the category is `category_id`."
  - sql: |
      SELECT p.name AS product_name, c.name AS category_name
      FROM products p, categories c;
    why:
      vi: "Ra 200 dòng: mỗi sản phẩm bị ghép với cả 8 nhóm. Thiếu điều kiện nói dòng nào đi với dòng nào."
      en: "200 rows: every product is paired with all 8 categories. The condition saying which rows belong together is missing."
  - sql: |
      SELECT p.name AS product_name, c.name AS category_name
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id;
    why:
      vi: "Thừa `Mystery box` và `Gift card 50`, hai sản phẩm chưa có nhóm. `LEFT JOIN` giữ cả dòng không ghép được; bài này cần `JOIN` thường."
      en: "`Mystery box` and `Gift card 50` are extra: they have no category. `LEFT JOIN` also keeps rows without a match; this task needs a plain `JOIN`."
---
