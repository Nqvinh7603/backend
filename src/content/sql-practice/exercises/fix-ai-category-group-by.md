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
    Cần **một dòng mỗi danh mục** với doanh thu từ đơn đã thanh toán. Sản phẩm không có danh mục gom vào một dòng tên `Uncategorized`. Truy vấn của AI ra nhiều dòng cho cùng một danh mục và làm mất phần không có danh mục.

    Cột: `category`, `revenue`.
  en: |
    The report needs **one row per category** with the revenue from paid orders. Products with no category go into one row named `Uncategorized`. The AI's query returns several rows per category and loses the uncategorised part.

    Columns: `category`, `revenue`.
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
    Độ mịn của kết quả do `GROUP BY` quyết định, không phải do cột trong `SELECT`. Cột thừa trong `GROUP BY` lặng lẽ chia nhỏ nhóm mà không báo lỗi. Thêm vào đó, inner join với bảng tra cứu tuỳ chọn làm rơi dòng có khoá ngoại NULL.
  en: |
    The grain of the result is set by `GROUP BY`, not by the `SELECT` list. An extra `GROUP BY` column silently splits groups without any error. On top of that, an inner join to an optional lookup table drops rows with a NULL foreign key.
---
