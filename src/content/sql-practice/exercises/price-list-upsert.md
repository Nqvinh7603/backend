---
order: 25
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: false
tables: [products]
title:
  vi: "Nhập bảng giá: thêm mới hoặc cập nhật (ON CONFLICT)"
  en: "Import a price list: insert or update (ON CONFLICT)"
prompt:
  vi: |
    Nhà cung cấp gửi bảng giá mới. Có sản phẩm đã nằm trong kho, có sản phẩm chưa.

    | id | category_id | name | price |
    | --- | --- | --- | --- |
    | 1 | 2 | PIXEL 9 5G | 749.00 |
    | 4 | 2 | NOKIA 3310 | 65.00 |
    | 19 | 7 | DDIA | 48.50 |
    | 26 | 2 | Pixel 9a | 499.00 |

    **Yêu cầu**

    Nạp bốn dòng trên bằng một câu `INSERT … ON CONFLICT`. `id` chưa có thì thêm sản phẩm. `id` đã có thì **chỉ đổi giá**: giữ nguyên `name`, `category_id` và `active` của mình.

    Sau đó `SELECT` **toàn bộ** bảng `products`: câu `SELECT` cuối cùng được chấm.

    **Đầu ra**

    - Cột: `id`, `name`, `price`, `active`, đủ 26 sản phẩm.
  en: |
    A supplier sends a new price list. Some products are already in the shop and some are not.

    | id | category_id | name | price |
    | --- | --- | --- | --- |
    | 1 | 2 | PIXEL 9 5G | 749.00 |
    | 4 | 2 | NOKIA 3310 | 65.00 |
    | 19 | 7 | DDIA | 48.50 |
    | 26 | 2 | Pixel 9a | 499.00 |

    **Task**

    Load the four rows with one `INSERT … ON CONFLICT`. If the `id` is new, add the product. If it exists, **change only the price**: keep our own `name`, `category_id` and `active`.

    Then `SELECT` the **whole** `products` table: the last `SELECT` is what gets graded.

    **Output**

    - Columns: `id`, `name`, `price`, `active`, for all 26 products.
hints:
  - vi: "`INSERT` thường sẽ dừng ở dòng đầu vì `id` 1 đã có. `ON CONFLICT (id)` cho biết phải làm gì thay vì báo lỗi."
    en: "A plain `INSERT` stops at the first row because `id` 1 exists. `ON CONFLICT (id)` says what to do instead of failing."
  - vi: "Dòng đang được chèn có tên là `EXCLUDED`; dòng đang nằm trong bảng thì gọi bằng tên bảng, `products`."
    en: "The row being inserted is called `EXCLUDED`; the row already in the table goes by the table name, `products`."
  - vi: "Kết thúc bằng `ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price`. Cột không nhắc tới thì giữ nguyên."
    en: "End with `ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price`. Columns you do not mention stay as they are."
solution: |
  INSERT INTO products (id, category_id, name, price) VALUES
    (1, 2, 'PIXEL 9 5G', 749.00),
    (4, 2, 'NOKIA 3310', 65.00),
    (19, 7, 'DDIA', 48.50),
    (26, 2, 'Pixel 9a', 499.00)
  ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price;

  SELECT id, name, price, active FROM products;
explain:
  vi: |
    `ON CONFLICT` cần một unique index trên cột được nêu (ở đây là khoá chính) và làm trọn trong một câu lệnh. Cách kiểm bằng `SELECT` rồi mới `INSERT` có khe hở: hai tiến trình cùng thấy chưa có, và một bên bị lỗi trùng khoá.
  en: |
    `ON CONFLICT` needs a unique index on the named column (here the primary key) and does everything in one statement. Checking with `SELECT` and then running `INSERT` leaves a gap: two processes both see nothing, and one of them fails on the duplicate key.
mistakes:
  - sql: |
      INSERT INTO products (id, category_id, name, price) VALUES
        (1, 2, 'PIXEL 9 5G', 749.00),
        (4, 2, 'NOKIA 3310', 65.00),
        (19, 7, 'DDIA', 48.50),
        (26, 2, 'Pixel 9a', 499.00)
      ON CONFLICT (id) DO NOTHING;

      SELECT id, name, price, active FROM products;
    why:
      vi: "Pixel 9a đã được thêm, nhưng Pixel 9 vẫn giá 799 thay vì 749. Giá cũ còn nguyên khi dùng `DO NOTHING`, hoặc khi gán lại `products.price` thay vì giá của `EXCLUDED`."
      en: "Pixel 9a was added, but Pixel 9 still costs 799 instead of 749. The old price stays with `DO NOTHING`, or when you assign `products.price` instead of the price in `EXCLUDED`."
  - sql: |
      INSERT INTO products (id, category_id, name, price) VALUES
        (1, 2, 'PIXEL 9 5G', 749.00),
        (4, 2, 'NOKIA 3310', 65.00),
        (19, 7, 'DDIA', 48.50),
        (26, 2, 'Pixel 9a', 499.00)
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, price = EXCLUDED.price;

      SELECT id, name, price, active FROM products;
    why:
      vi: "Giá đúng nhưng tên bị ghi đè: sản phẩm 19 thành `DDIA`. Đề chỉ cho đổi `price` ở sản phẩm đã có."
      en: "The prices are right but names were overwritten: product 19 became `DDIA`. For existing products the task changes only `price`."
  - sql: |
      INSERT INTO products (id, category_id, name, price) VALUES
        (1, 2, 'PIXEL 9 5G', 749.00),
        (4, 2, 'NOKIA 3310', 65.00),
        (19, 7, 'DDIA', 48.50),
        (26, 2, 'Pixel 9a', 499.00)
      ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price, active = EXCLUDED.active;

      SELECT id, name, price, active FROM products;
    why:
      vi: "Nokia 3310 đã ngừng bán nay lại thành `active`. Bảng giá không có cột đó, nên `EXCLUDED.active` mang giá trị mặc định `true`."
      en: "Nokia 3310 was discontinued but is `active` again. The price list has no such column, so `EXCLUDED.active` carries the default, `true`."
---
