---
order: 3
difficulty: easy
minutes: 6
access: free
kind: write
orderMatters: false
tables: [categories, products]
title:
  vi: Danh mục có từ 3 sản phẩm đang bán
  en: Categories with at least 3 active products
prompt:
  vi: |
    Trang chủ chỉ hiện danh mục có đủ hàng để bày, tức từ 3 sản phẩm đang bán trở lên.

    **Yêu cầu**

    Tìm các danh mục có **ít nhất 3** sản phẩm đang bán (`active = true`).

    **Đầu ra**

    - Cột: `category_name`, `product_count`.
  en: |
    The home page only shows categories with enough to display: 3 or more active products.

    **Task**

    Find the categories that have **at least 3** active products (`active = true`).

    **Output**

    - Columns: `category_name`, `product_count`.
hints:
  - vi: "Lọc từng dòng (`active`) ở `WHERE`, lọc theo nhóm (số đếm) ở `HAVING`."
    en: "Filter rows (`active`) in `WHERE`, filter groups (the count) in `HAVING`."
  - vi: "Không viết được `WHERE COUNT(*) >= 3`: hàm gộp chưa có khi `WHERE` chạy."
    en: "`WHERE COUNT(*) >= 3` is not allowed: aggregates do not exist yet when `WHERE` runs."
solution: |
  SELECT c.name AS category_name, COUNT(*) AS product_count
  FROM categories c
  JOIN products p ON p.category_id = c.id
  WHERE p.active
  GROUP BY c.id, c.name
  HAVING COUNT(*) >= 3;
explain:
  vi: |
    Thứ tự chạy: `FROM/JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT`. Lọc sản phẩm ở `WHERE` trước khi gộp, rồi lọc nhóm bằng `HAVING`.
  en: |
    Logical order: `FROM/JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT`. Filter products in `WHERE` before grouping, then filter groups with `HAVING`.
---
