---
order: -19
difficulty: easy
minutes: 5
access: free
kind: write
orderMatters: false
tables: [products]
title:
  vi: In bảng giá của cửa hàng
  en: Print the shop's price list
prompt:
  vi: |
    Cửa hàng cần in bảng giá. Bảng `products` có 5 cột, nhưng tờ giấy in chỉ cần tên và giá.

    **Yêu cầu**

    Lấy tên và giá của mọi sản phẩm trong bảng `products`, kể cả sản phẩm đã ngừng bán.

    **Đầu ra**

    - Cột: `product_name` (tên sản phẩm), `price`.
    - Đủ 25 dòng, thứ tự nào cũng được.
  en: |
    The shop needs a printed price list. The `products` table has 5 columns, but the printout needs only the name and the price.

    **Task**

    Get the name and price of every product in `products`, including the ones no longer sold.

    **Output**

    - Columns: `product_name` (the product's name), `price`.
    - All 25 rows, in any order.
hints:
  - vi: "Sau `SELECT` là tên các cột cần lấy, cách nhau bằng dấu phẩy. Sau `FROM` là tên bảng."
    en: "After `SELECT`, list the columns you want, separated by commas. After `FROM` comes the table."
  - vi: "Trong bảng, cột tên là `name`. Muốn nó hiện ra với tên khác thì viết `AS` rồi tới tên mới."
    en: "In the table the column is called `name`. To show it under another name, write `AS` and then the new name."
  - vi: "`SELECT name AS product_name, … FROM products;`"
    en: "`SELECT name AS product_name, … FROM products;`"
solution: |
  SELECT name AS product_name, price
  FROM products;
explain:
  vi: |
    `AS` chỉ đổi tên cột trong kết quả, bảng `products` vẫn giữ tên `name`. Lấy đúng cột cần dùng thay cho `SELECT *` giúp người đọc biết bạn dùng gì, và máy không phải gửi dữ liệu thừa.
  en: |
    `AS` renames the column in the result only; in the table it is still `name`. Naming the columns you need instead of writing `SELECT *` tells readers what you use and saves sending data nobody asked for.
mistakes:
  - sql: |
      SELECT 'name' AS product_name, price
      FROM products;
    why:
      vi: "Dòng nào cũng ghi chữ `name`. Trong SQL, thứ nằm trong nháy đơn là một đoạn chữ, không phải tên cột. Bỏ cặp nháy đi."
      en: "Every row says `name`. In SQL, anything in single quotes is a piece of text, not a column. Remove the quotes."
  - sql: |
      SELECT name AS product_name, price
      FROM products
      LIMIT 5;
    why:
      vi: "Mới có 5 dòng đầu. Bảng mẫu trong đề chỉ hiện 5 dòng cho gọn, còn bảng thật có 25 sản phẩm. Bỏ `LIMIT`."
      en: "Only the first 5 rows. The sample in the task shows 5 rows to stay short, but the real table has 25 products. Remove `LIMIT`."
  - sql: |
      SELECT name AS product_name, price
      FROM products
      WHERE active;
    why:
      vi: "Thiếu 4 sản phẩm đã ngừng bán, ví dụ `Nokia 3310`. Đề cần mọi sản phẩm, nên không lọc gì cả."
      en: "The 4 products no longer sold are missing, `Nokia 3310` for example. The task wants every product, so do not filter."
---
