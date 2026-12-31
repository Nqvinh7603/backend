---
order: 31
difficulty: hard
minutes: 14
access: pro
kind: write
orderMatters: false
tables: [stock_moves]
title:
  vi: "Tìm lúc kho bị âm lần đầu"
  en: "Find when stock first went below zero"
prompt:
  vi: |
    Kho không thể âm, nhưng cộng sổ nhập xuất thì có sản phẩm bị âm. Cần biết dòng nào làm sai đầu tiên để đi hỏi.

    **Yêu cầu**

    `quantity` dương là nhập, âm là xuất. Tồn kho sau mỗi dòng là tổng từ đầu tới dòng đó, theo thứ tự `created_at` rồi `id`. Với mỗi sản phẩm từng bị âm, tìm **dòng đầu tiên** làm tồn kho xuống dưới 0.

    **Đầu ra**

    - Cột: `product_id`, `move_id`, `stock` (tồn kho ngay sau dòng đó).
  en: |
    Stock cannot be negative, yet adding up the stock moves gives negative numbers for some products. The team needs the first row that went wrong.

    **Task**

    A positive `quantity` is stock in, a negative one is stock out. Stock after a row is the sum from the start up to that row, ordered by `created_at`, then `id`. For each product that ever went negative, find the **first row** that took its stock below 0.

    **Output**

    - Columns: `product_id`, `move_id`, `stock` (the stock right after that row).
hints:
  - vi: "Tồn kho sau từng dòng là tổng cộng dồn: `SUM(quantity) OVER (PARTITION BY product_id ORDER BY …)`."
    en: "Stock after each row is a running total: `SUM(quantity) OVER (PARTITION BY product_id ORDER BY …)`."
  - vi: "Hai dòng có thể cùng `created_at`. Thêm `id` vào `ORDER BY` của window để mỗi dòng có tổng riêng."
    en: "Two rows can share a `created_at`. Add `id` to the window's `ORDER BY` so each row gets its own total."
  - vi: "`DISTINCT ON (product_id)` cùng `ORDER BY product_id, created_at, id` giữ dòng sớm nhất của mỗi sản phẩm."
    en: "`DISTINCT ON (product_id)` with `ORDER BY product_id, created_at, id` keeps the earliest row per product."
solution: |
  WITH levels AS (
    SELECT product_id, id, created_at,
           SUM(quantity) OVER (PARTITION BY product_id ORDER BY created_at, id) AS stock
    FROM stock_moves
  )
  SELECT DISTINCT ON (product_id) product_id, id AS move_id, stock
  FROM levels
  WHERE stock < 0
  ORDER BY product_id, created_at, id;
explain:
  vi: |
    Sản phẩm 17 âm vì bán trước khi nhập kho được ghi, tức là lỗi thứ tự ghi sổ. Sản phẩm 12 âm vì một món hỏng được ghi sau khi đã bán hết. Biết đúng dòng đầu tiên thì mới phân biệt được hai kiểu lỗi này. Để chặn từ đầu, trừ kho bằng `UPDATE … SET stock = stock - 1 WHERE stock >= 1` rồi xem có dòng nào được sửa không.
  en: |
    Product 17 is negative because it was sold before its purchase was entered, a bookkeeping order problem. Product 12 is negative because a broken unit was entered after everything had been sold. Only the exact first row tells these two apart. To prevent it, reduce stock with `UPDATE … SET stock = stock - 1 WHERE stock >= 1` and check whether a row changed.
mistakes:
  - sql: |
      WITH levels AS (
        SELECT product_id, id, created_at,
               SUM(quantity) OVER (PARTITION BY product_id ORDER BY created_at) AS stock
        FROM stock_moves
      )
      SELECT DISTINCT ON (product_id) product_id, id AS move_id, stock
      FROM levels
      WHERE stock < 0
      ORDER BY product_id, created_at, id;
    why:
      vi: "Sản phẩm 12 chỉ vào dòng 12 thay vì 13. Hai dòng này cùng `created_at`, và khi `ORDER BY` bằng nhau thì window cộng cả hai cho cả hai dòng."
      en: "Product 12 points at row 12 instead of 13. The two rows share `created_at`, and with a tied `ORDER BY` the window adds both to each of them."
  - sql: |
      WITH levels AS (
        SELECT product_id, id, created_at,
               SUM(quantity) OVER (PARTITION BY product_id ORDER BY created_at, id) AS stock
        FROM stock_moves
      )
      SELECT DISTINCT ON (product_id) product_id, id AS move_id, stock
      FROM levels
      WHERE stock <= 0
      ORDER BY product_id, created_at, id;
    why:
      vi: "Có thêm sản phẩm 13, dù kho của nó chỉ về đúng 0. Bán hết hàng không phải là lỗi: chỉ lấy khi nhỏ hơn 0."
      en: "Product 13 appears although its stock only reached exactly 0. Selling out is not an error: take rows below 0 only."
  - sql: |
      WITH levels AS (
        SELECT product_id, id, created_at,
               SUM(quantity) OVER (PARTITION BY product_id ORDER BY created_at, id) AS stock
        FROM stock_moves
      )
      SELECT product_id, id AS move_id, stock
      FROM levels
      WHERE stock < 0;
    why:
      vi: "Sản phẩm 14 ra hai dòng, 7 và 16, vì kho của nó bị âm hai lần. Đề chỉ cần lần đầu."
      en: "Product 14 appears twice, rows 7 and 16, because its stock went negative twice. The task wants the first time only."
  - sql: |
      WITH levels AS (
        SELECT product_id, id, created_at,
               SUM(quantity) OVER (PARTITION BY product_id ORDER BY created_at, id) AS stock
        FROM stock_moves
      )
      SELECT DISTINCT ON (product_id) product_id, id AS move_id, stock
      FROM levels
      WHERE stock < 0
      ORDER BY product_id, stock;
    why:
      vi: "Sản phẩm 14 ra dòng 16 (âm 2), là lúc âm nhiều nhất chứ không phải lúc âm đầu tiên. `DISTINCT ON` giữ dòng đứng đầu theo `ORDER BY`."
      en: "Product 14 gives row 16 (minus 2), the lowest point rather than the first. `DISTINCT ON` keeps whichever row `ORDER BY` puts first."
---
