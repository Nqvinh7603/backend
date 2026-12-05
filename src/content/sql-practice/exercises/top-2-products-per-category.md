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
---
