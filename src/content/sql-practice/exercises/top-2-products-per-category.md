---
order: 6
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: false
tables: [categories, products]
title:
  vi: Hai sản phẩm đắt nhất mỗi danh mục
  en: Two most expensive products per category
prompt:
  vi: |
    Trang danh mục đặt 2 sản phẩm đắt nhất lên đầu.

    **Yêu cầu**

    Với mỗi danh mục, lấy **2** sản phẩm đang bán (`active`) đắt nhất. Giá bằng nhau thì `id` nhỏ hơn đứng trước. Bỏ qua sản phẩm không có danh mục.

    **Đầu ra**

    - Cột: `category_name`, `product_name`, `price`, `rank` (1 hoặc 2).
  en: |
    Each category page puts its 2 most expensive products on top.

    **Task**

    For each category, return the **2** most expensive active products. On equal prices, the smaller `id` comes first. Skip products with no category.

    **Output**

    - Columns: `category_name`, `product_name`, `price`, `rank` (1 or 2).
hints:
  - vi: "`LIMIT 2` chỉ cắt cả bảng, không cắt từng nhóm. Cần window function."
    en: "`LIMIT 2` cuts the whole result, not each group. You need a window function."
  - vi: "`ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY price DESC, id)` trong một CTE hoặc subquery."
    en: "`ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY price DESC, id)` in a CTE or subquery."
  - vi: "Không lọc được window function ở `WHERE` cùng tầng: lọc `rank <= 2` ở query ngoài."
    en: "You cannot filter a window function in the same level's `WHERE`: filter `rank <= 2` in the outer query."
solution: |
  WITH ranked AS (
    SELECT p.category_id, p.name, p.price,
           ROW_NUMBER() OVER (PARTITION BY p.category_id ORDER BY p.price DESC, p.id) AS rank
    FROM products p
    WHERE p.active AND p.category_id IS NOT NULL
  )
  SELECT c.name AS category_name, r.name AS product_name, r.price, r.rank
  FROM ranked r
  JOIN categories c ON c.id = r.category_id
  WHERE r.rank <= 2;
explain:
  vi: |
    `ROW_NUMBER` đánh số trong từng partition; thêm `id` vào `ORDER BY` để giá bằng nhau vẫn ra thứ tự cố định (Galaxy S25 và iPhone 16 cùng 899). `RANK()` sẽ cho hai dòng cùng hạng 1.
  en: |
    `ROW_NUMBER` numbers rows inside each partition; adding `id` to `ORDER BY` makes ties deterministic (Galaxy S25 and iPhone 16 both cost 899). `RANK()` would give both rank 1.
mistakes:
  - sql: |
      WITH ranked AS (
        SELECT p.category_id, p.name, p.price,
               RANK() OVER (PARTITION BY p.category_id ORDER BY p.price DESC) AS rank
        FROM products p
        WHERE p.active AND p.category_id IS NOT NULL
      )
      SELECT c.name AS category_name, r.name AS product_name, r.price, r.rank
      FROM ranked r
      JOIN categories c ON c.id = r.category_id
      WHERE r.rank <= 2;
    why:
      vi: "iPhone 16 và Power bank ra hạng 1 thay vì 2. `RANK()` cho các sản phẩm cùng giá chung một hạng, còn đề tách chúng theo `id`: xem lại hàm xếp hạng và `ORDER BY` trong `OVER`."
      en: "iPhone 16 and Power bank get rank 1 instead of 2. `RANK()` gives equal prices the same rank, while the task separates them by `id`: check the ranking function and the `ORDER BY` in `OVER`."
  - sql: |
      WITH ranked AS (
        SELECT p.category_id, p.name, p.price,
               ROW_NUMBER() OVER (PARTITION BY p.category_id ORDER BY p.price DESC, p.id) AS rank
        FROM products p
        WHERE p.category_id IS NOT NULL
      )
      SELECT c.name AS category_name, r.name AS product_name, r.price, r.rank
      FROM ranked r
      JOIN categories c ON c.id = r.category_id
      WHERE r.rank <= 2;
    why:
      vi: "Có Earbuds và Chef knife dù cả hai đã ngừng bán; Chef knife còn chiếm chỗ của Coffee grinder ở Kitchen. Sản phẩm chưa được lọc theo `active` trước khi xếp hạng."
      en: "Earbuds and Chef knife are listed although both are inactive, and Chef knife takes Coffee grinder's place in Kitchen. Products are not filtered by `active` before they are ranked."
  - sql: |
      WITH ranked AS (
        SELECT p.category_id, p.name, p.price, p.active,
               ROW_NUMBER() OVER (PARTITION BY p.category_id ORDER BY p.price DESC, p.id) AS rank
        FROM products p
        WHERE p.category_id IS NOT NULL
      )
      SELECT c.name AS category_name, r.name AS product_name, r.price, r.rank
      FROM ranked r
      JOIN categories c ON c.id = r.category_id
      WHERE r.active AND r.rank <= 2;
    why:
      vi: "Kitchen thiếu Coffee grinder: Chef knife đã ngừng bán vẫn chiếm hạng 2 rồi mới bị loại. Điều kiện `active` đang nằm ở truy vấn ngoài, sau bước xếp hạng."
      en: "Kitchen is missing Coffee grinder: the inactive Chef knife still takes rank 2 and is removed only afterwards. The `active` condition sits in the outer query, after the ranking step."
  - sql: |
      WITH ranked AS (
        SELECT p.category_id, p.name, p.price,
               DENSE_RANK() OVER (PARTITION BY p.category_id ORDER BY p.price DESC) AS rank
        FROM products p
        WHERE p.active AND p.category_id IS NOT NULL
      )
      SELECT c.name AS category_name, r.name AS product_name, r.price, r.rank
      FROM ranked r
      JOIN categories c ON c.id = r.category_id
      WHERE r.rank <= 2;
    why:
      vi: "Thừa Pixel 9 và Phone case, nên Phones và Accessories có 3 dòng. `DENSE_RANK()` cho hai sản phẩm cùng giá chung hạng 1 rồi đếm tiếp hạng 2, và `rank <= 2` giữ cả 3."
      en: "Pixel 9 and Phone case are extra, so Phones and Accessories have 3 rows. `DENSE_RANK()` puts two equal prices at rank 1 and goes on to rank 2, and `rank <= 2` keeps all 3."
---
