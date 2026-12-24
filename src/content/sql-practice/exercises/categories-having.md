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
mistakes:
  - sql: |
      SELECT c.name AS category_name, COUNT(*) AS product_count
      FROM categories c
      JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.name
      HAVING COUNT(*) >= 3;
    why:
      vi: "Thừa dòng Laptops, còn Phones và Kitchen ra 4 thay vì 3. Sản phẩm ngừng bán vẫn được đếm; `COUNT(active)` cũng không bỏ chúng, vì `false` không phải NULL."
      en: "Laptops is extra, and Phones and Kitchen show 4 instead of 3. Inactive products are still counted; `COUNT(active)` does not skip them either, because `false` is not NULL."
  - sql: |
      SELECT c.name AS category_name, COUNT(*) AS product_count
      FROM categories c
      JOIN products p ON p.category_id = c.id
      WHERE p.active
      GROUP BY c.id, c.name
      HAVING COUNT(*) > 3;
    why:
      vi: "Chỉ còn Accessories, thiếu Kitchen, Phones và Books, mỗi danh mục có đúng 3 sản phẩm đang bán. \"Ít nhất 3\" tính cả 3: xem lại phép so sánh ở `HAVING`."
      en: "Only Accessories is left; Kitchen, Phones and Books, with exactly 3 active products each, are missing. \"At least 3\" includes 3: check the comparison in `HAVING`."
  - sql: |
      SELECT c.name AS category_name, COUNT(*) AS product_count
      FROM categories c
      JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.name
      HAVING COUNT(*) FILTER (WHERE p.active) >= 3;
    why:
      vi: "Đúng bốn danh mục, nhưng Phones và Kitchen ra 4 thay vì 3. Điều kiện `active` mới áp dụng ở `HAVING`, còn `product_count` vẫn đếm cả sản phẩm ngừng bán."
      en: "The four categories are right, but Phones and Kitchen show 4 instead of 3. The `active` condition applies only in `HAVING`, while `product_count` still counts inactive products."
  - sql: |
      SELECT c.name AS category_name, COUNT(*) FILTER (WHERE p.active) AS product_count
      FROM categories c
      JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.name
      HAVING COUNT(*) >= 3;
    why:
      vi: "Thừa dòng Laptops với `product_count` là 2. `HAVING` thấy đủ 3 sản phẩm vì tính cả Chromebook đã ngừng bán: hai phép đếm đang dùng hai điều kiện khác nhau."
      en: "Laptops is extra, with a `product_count` of 2. `HAVING` sees 3 products because it includes the inactive Chromebook: the two counts use different conditions."
---
