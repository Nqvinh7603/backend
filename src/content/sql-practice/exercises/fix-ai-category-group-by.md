---
order: 18
difficulty: medium
minutes: 10
access: pro
kind: fix
orderMatters: false
tables: [categories, products, orders, order_items]
title:
  vi: "Sửa SQL của AI: doanh thu theo danh mục bị tách dòng"
  en: "Fix the AI's SQL: category revenue split into many rows"
prompt:
  vi: |
    Báo cáo doanh thu cần **một dòng mỗi danh mục**, từ các đơn đã thanh toán.

    **Yêu cầu**

    Sản phẩm không có danh mục gom vào một dòng tên `Uncategorized`. Truy vấn của AI bên dưới sai; sửa lại. Nó ra nhiều dòng cho cùng một danh mục và làm mất phần không có danh mục.

    **Đầu ra**

    - Cột: `category`, `revenue`.
  en: |
    The revenue report needs **one row per category**, from paid orders.

    **Task**

    Products with no category go into one row named `Uncategorized`. The AI's query below is wrong; fix it. It returns several rows per category and loses the uncategorised part.

    **Output**

    - Columns: `category`, `revenue`.
hints:
  - vi: "`GROUP BY` có thêm `p.name` nên mỗi sản phẩm là một nhóm."
    en: "`GROUP BY` includes `p.name`, so every product becomes its own group."
  - vi: "`JOIN categories` (inner) bỏ sản phẩm có `category_id` NULL: dùng `LEFT JOIN` và `COALESCE(c.name, 'Uncategorized')`."
    en: "The inner `JOIN categories` drops products with a NULL `category_id`: use `LEFT JOIN` and `COALESCE(c.name, 'Uncategorized')`."
buggy: |
  -- AI: "revenue per category"
  SELECT c.name AS category, SUM(i.quantity * i.unit_price) AS revenue
  FROM order_items i
  JOIN orders o ON o.id = i.order_id
  JOIN products p ON p.id = i.product_id
  JOIN categories c ON c.id = p.category_id
  WHERE o.status = 'paid'
  GROUP BY c.name, p.name;
solution: |
  SELECT COALESCE(c.name, 'Uncategorized') AS category, SUM(i.quantity * i.unit_price) AS revenue
  FROM order_items i
  JOIN orders o ON o.id = i.order_id
  JOIN products p ON p.id = i.product_id
  LEFT JOIN categories c ON c.id = p.category_id
  WHERE o.status = 'paid'
  GROUP BY COALESCE(c.name, 'Uncategorized');
explain:
  vi: |
    Granularity của kết quả do `GROUP BY` quyết định, không phải do cột trong `SELECT`. Cột thừa trong `GROUP BY` lặng lẽ chia nhỏ nhóm mà không báo lỗi. Thêm vào đó, inner join với bảng lookup tuỳ chọn làm rơi dòng có foreign key NULL.
  en: |
    The grain of the result is set by `GROUP BY`, not by the `SELECT` list. An extra `GROUP BY` column silently splits groups without any error. On top of that, an inner join to an optional lookup table drops rows with a NULL foreign key.
mistakes:
  - sql: "@buggy"
    why:
      vi: "Ra 23 dòng thay vì 8: `GROUP BY` có `p.name` nên mỗi sản phẩm là một nhóm, riêng Accessories đã thành 5 dòng. `JOIN categories` còn bỏ mất sản phẩm không có danh mục."
      en: "23 rows instead of 8: `p.name` in `GROUP BY` makes every product its own group, so Accessories alone takes 5 rows. `JOIN categories` also drops products with no category."
  - sql: |
      SELECT c.name AS category, SUM(i.quantity * i.unit_price) AS revenue
      FROM order_items i
      JOIN orders o ON o.id = i.order_id
      JOIN products p ON p.id = i.product_id
      JOIN categories c ON c.id = p.category_id
      WHERE o.status = 'paid'
      GROUP BY c.name;
    why:
      vi: "Thiếu dòng `Uncategorized` (683.00). Mystery box và Gift card 50 có `category_id` là NULL, không khớp danh mục nào, nên phép JOIN với `categories` đã loại chúng."
      en: "The `Uncategorized` row (683.00) is missing. Mystery box and Gift card 50 have a NULL `category_id` and match no category, so the join to `categories` removes them."
  - sql: |
      SELECT c.name AS category, SUM(i.quantity * i.unit_price) AS revenue
      FROM order_items i
      JOIN orders o ON o.id = i.order_id
      JOIN products p ON p.id = i.product_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE o.status = 'paid'
      GROUP BY c.name;
    why:
      vi: "Dòng 683.00 có `category` là NULL thay vì `Uncategorized`. `LEFT JOIN` đã giữ các sản phẩm này, nhưng `c.name` của chúng là NULL: xem lại cột `category` trong `SELECT`."
      en: "The 683.00 row has a NULL `category` instead of `Uncategorized`. `LEFT JOIN` keeps these products, but their `c.name` is NULL: look at the `category` column in `SELECT`."
  - sql: |
      SELECT COALESCE(c.name, 'Uncategorized') AS category, SUM(i.quantity * i.unit_price) AS revenue
      FROM order_items i
      JOIN orders o ON o.id = i.order_id
      JOIN products p ON p.id = i.product_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE o.status = 'paid'
      GROUP BY COALESCE(c.name, 'Uncategorized'), p.name;
    why:
      vi: "Đã có `Uncategorized`, nhưng kết quả vẫn là 25 dòng, mỗi sản phẩm một dòng. `GROUP BY` quyết định mỗi dòng đại diện cho cái gì, và `p.name` vẫn còn trong đó."
      en: "`Uncategorized` is there now, but you still get 25 rows, one per product. `GROUP BY` decides what each row stands for, and `p.name` is still in it."
---
