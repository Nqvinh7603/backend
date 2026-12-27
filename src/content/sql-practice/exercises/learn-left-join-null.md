---
order: -14
difficulty: easy
minutes: 8
access: free
kind: write
orderMatters: false
tables: [users, orders]
title:
  vi: Ai đăng ký rồi mà chưa mua gì
  en: Signed up but never ordered
prompt:
  vi: |
    Cửa hàng muốn gửi một lời chào tới những người đã đăng ký nhưng chưa đặt đơn nào.

    **Yêu cầu**

    Tìm mọi người dùng không có dòng nào trong bảng `orders`. Đơn đã huỷ vẫn tính là đã đặt.

    **Đầu ra**

    - Cột: `user_id`, `email`.
  en: |
    The shop wants to say hello to people who signed up but never placed an order.

    **Task**

    Find every user with no row in the `orders` table. A cancelled order still counts as an order.

    **Output**

    - Columns: `user_id`, `email`.
hints:
  - vi: "`JOIN` thường làm mất đúng những người bạn đang tìm. Loại nào giữ lại mọi dòng của bảng bên trái?"
    en: "A plain `JOIN` drops exactly the people you are looking for. Which kind keeps every row of the left table?"
  - vi: "Sau `LEFT JOIN`, người chưa có đơn nhận một dòng mà mọi cột của `orders` là NULL. Lọc theo `o.id`."
    en: "After a `LEFT JOIN`, a user with no order gets one row where every `orders` column is NULL. Filter on `o.id`."
  - vi: "`FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE o.id IS NULL`"
    en: "`FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE o.id IS NULL`"
solution: |
  SELECT u.id AS user_id, u.email
  FROM users u
  LEFT JOIN orders o ON o.user_id = u.id
  WHERE o.id IS NULL;
explain:
  vi: |
    `o.id` là khoá chính nên đơn có thật không bao giờ có `o.id` là NULL. Vì vậy `o.id IS NULL` chỉ có thể nghĩa là "không ghép được đơn nào". Đừng chọn cột vốn cho phép trống như `coupon_code`: đơn không có mã giảm giá cũng sẽ lọt vào.
  en: |
    `o.id` is the primary key, so a real order never has a NULL `o.id`. That makes `o.id IS NULL` mean one thing only: no order matched. Do not pick a column that may be empty, like `coupon_code`: orders without a coupon would get in too.
mistakes:
  - sql: |
      SELECT u.id AS user_id, u.email
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE o.id = NULL;
    why:
      vi: "Không ra dòng nào. So sánh với NULL bằng `=` không bao giờ đúng, kể cả khi ô đó trống. Viết `IS NULL`."
      en: "No rows at all. Comparing with NULL using `=` is never true, even when the cell is empty. Write `IS NULL`."
  - sql: |
      SELECT u.id AS user_id, u.email
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id;
    why:
      vi: "Có cả người đã mua, và người mua nhiều đơn hiện nhiều lần. `LEFT JOIN` mới giữ đủ mọi người; còn thiếu bước lọc lấy những dòng không ghép được đơn."
      en: "This includes people who did order, once per order. `LEFT JOIN` has kept everybody; you still need to filter for the rows where no order matched."
  - sql: |
      SELECT u.id AS user_id, u.email
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE o.coupon_code IS NULL;
    why:
      vi: "Lọt cả người đã mua mà không dùng mã giảm giá, vì `coupon_code` của họ vốn trống. Kiểm tra một cột không bao giờ trống trong đơn thật, như `o.id`."
      en: "People who ordered without a coupon got in, because their `coupon_code` is empty anyway. Check a column that is never empty in a real order, such as `o.id`."
---
