---
order: 35
difficulty: hard
minutes: 15
access: pro
kind: write
orderMatters: false
tables: [categories, products, orders, order_items]
title:
  vi: "Doanh thu theo nhóm hàng lớn, kèm dòng tổng"
  en: "Revenue per main category, with a total row"
prompt:
  vi: |
    Báo cáo cho sếp: doanh thu theo nhóm hàng **lớn**, cuối bảng có một dòng tổng.

    **Yêu cầu**

    Tính trên đơn `paid`. Nhóm con cộng vào nhóm cha (`parent_id`): Phones và Laptops tính vào Electronics. Sản phẩm không có danh mục gom vào `Uncategorized`. Thêm một dòng `Total` cộng tất cả.

    **Đầu ra**

    - Cột: `category`, `revenue`.
  en: |
    A report for the boss: revenue per **main** category, with a total row at the end.

    **Task**

    Use `paid` orders. Subcategories count towards their parent (`parent_id`): Phones and Laptops belong to Electronics. Products with no category go into `Uncategorized`. Add one `Total` row for everything.

    **Output**

    - Columns: `category`, `revenue`.
hints:
  - vi: "Join `categories` hai lần: một lần cho danh mục của sản phẩm, một lần cho danh mục cha. Tên nhóm lớn là `COALESCE(parent.name, c.name)`."
    en: "Join `categories` twice: once for the product's category, once for its parent. The main category name is `COALESCE(parent.name, c.name)`."
  - vi: "`GROUP BY ROLLUP (…)` tự thêm dòng tổng, với cột nhóm là NULL."
    en: "`GROUP BY ROLLUP (…)` adds the total row by itself, with NULL in the grouped column."
  - vi: "Lúc này có hai dòng NULL. `GROUPING(…) = 1` chỉ đúng ở dòng tổng."
    en: "Now two rows are NULL. `GROUPING(…) = 1` is true for the total row only."
solution: |
  SELECT CASE WHEN GROUPING(COALESCE(parent.name, c.name)) = 1 THEN 'Total'
              ELSE COALESCE(COALESCE(parent.name, c.name), 'Uncategorized') END AS category,
         SUM(i.quantity * i.unit_price) AS revenue
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  JOIN products p ON p.id = i.product_id
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN categories parent ON parent.id = c.parent_id
  WHERE o.status = 'paid'
  GROUP BY ROLLUP (COALESCE(parent.name, c.name));
explain:
  vi: |
    NULL của dòng tổng và NULL do thiếu dữ liệu trông y hệt nhau, chỉ `GROUPING` phân biệt được. `ROLLUP` với nhiều cột, ví dụ `ROLLUP (nhóm, tháng)`, còn cho tổng từng nhóm. Tính trong một lần đọc bảng nên dòng tổng luôn khớp với các dòng ở trên.
  en: |
    The NULL of the total row and a NULL from missing data look the same; only `GROUPING` tells them apart. `ROLLUP` over several columns, such as `ROLLUP (category, month)`, also gives a subtotal per category. Everything comes from one pass over the tables, so the total always matches the rows above it.
mistakes:
  - sql: |
      SELECT COALESCE(COALESCE(parent.name, c.name), 'Total') AS category,
             SUM(i.quantity * i.unit_price) AS revenue
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      JOIN products p ON p.id = i.product_id
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories parent ON parent.id = c.parent_id
      WHERE o.status = 'paid'
      GROUP BY ROLLUP (COALESCE(parent.name, c.name));
    why:
      vi: "Có hai dòng `Total`: 48226.50 và 683.00. Dòng 683.00 là sản phẩm không có danh mục, cũng NULL nên bị gọi nhầm tên. Dùng `GROUPING` để phân biệt."
      en: "There are two `Total` rows: 48226.50 and 683.00. The 683.00 row is the products with no category, also NULL, so it got the wrong name. Use `GROUPING` to tell them apart."
  - sql: |
      SELECT CASE WHEN GROUPING(c.name) = 1 THEN 'Total' ELSE COALESCE(c.name, 'Uncategorized') END AS category,
             SUM(i.quantity * i.unit_price) AS revenue
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      JOIN products p ON p.id = i.product_id
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories parent ON parent.id = c.parent_id
      WHERE o.status = 'paid'
      GROUP BY ROLLUP (c.name);
    why:
      vi: "Ra 9 dòng, Phones và Laptops đứng riêng. Đang gom theo danh mục của sản phẩm, chưa cộng vào nhóm cha."
      en: "9 rows, with Phones and Laptops on their own. This groups by the product's category and does not add it to the parent."
  - sql: |
      SELECT CASE WHEN GROUPING(COALESCE(parent.name, c.name)) = 1 THEN 'Total' ELSE COALESCE(parent.name, c.name) END AS category,
             SUM(i.quantity * i.unit_price) AS revenue
      FROM orders o
      JOIN order_items i ON i.order_id = o.id
      JOIN products p ON p.id = i.product_id
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories parent ON parent.id = c.parent_id
      WHERE o.status = 'paid'
      GROUP BY ROLLUP (COALESCE(parent.name, c.name));
    why:
      vi: "Mất dòng `Uncategorized` nên `Total` cũng hụt 683.00. `JOIN categories` bỏ sản phẩm chưa có danh mục."
      en: "The `Uncategorized` row is gone, so `Total` is short by 683.00 as well. `JOIN categories` drops products that have no category."
---
