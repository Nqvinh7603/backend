---
order: 39
difficulty: hard
minutes: 14
access: pro
kind: write
orderMatters: false
tables: [orders, order_items, products]
title:
  vi: "Hai món hay được mua cùng nhau"
  en: "Products often bought together"
prompt:
  vi: |
    Trang sản phẩm muốn có mục "thường mua kèm", lấy từ các đơn đã có.

    **Yêu cầu**

    Trong các đơn `paid`, tìm những cặp sản phẩm nằm chung trong **từ 3 đơn trở lên**. Mỗi cặp chỉ ra một lần, `product_a` là món có `id` nhỏ hơn.

    **Đầu ra**

    - Cột: `product_a`, `product_b` (tên sản phẩm), `orders` (số đơn có cả hai).
  en: |
    The product page wants a "bought together" section, based on past orders.

    **Task**

    In `paid` orders, find the pairs of products that appear together in **3 or more orders**. List each pair once, with the smaller product `id` as `product_a`.

    **Output**

    - Columns: `product_a`, `product_b` (product names), `orders` (how many orders contain both).
hints:
  - vi: "Ghép `order_items` với chính nó theo `order_id`: mỗi dòng là một cặp món trong cùng đơn."
    en: "Join `order_items` to itself on `order_id`: each row is a pair of items in one order."
  - vi: "`b.product_id > a.product_id` bỏ cặp ngược chiều và cặp một món với chính nó."
    en: "`b.product_id > a.product_id` removes reversed pairs and an item paired with itself."
  - vi: "Lọc cặp sau khi đếm bằng `HAVING COUNT(*) >= 3`."
    en: "Filter pairs after counting with `HAVING COUNT(*) >= 3`."
solution: |
  SELECT pa.name AS product_a, pb.name AS product_b, COUNT(*) AS orders
  FROM order_items a
  JOIN order_items b ON b.order_id = a.order_id AND b.product_id > a.product_id
  JOIN orders o ON o.id = a.order_id
  JOIN products pa ON pa.id = a.product_id
  JOIN products pb ON pb.id = b.product_id
  WHERE o.status = 'paid'
  GROUP BY pa.id, pb.id
  HAVING COUNT(*) >= 3;
explain:
  vi: |
    Đơn có n món thì sinh ra n × (n − 1) / 2 cặp, nên một đơn 100 món cho 4.950 dòng. Cửa hàng lớn thường tính trước ban đêm rồi lưu ra bảng riêng. Món bán chạy sẽ đi kèm với mọi thứ, nên gợi ý tốt còn phải chia cho độ phổ biến của từng món.
  en: |
    An order with n items makes n × (n − 1) / 2 pairs, so one order of 100 items gives 4,950 rows. Large shops compute this at night and store it in its own table. A best seller appears next to everything, so good suggestions also divide by how popular each item is.
mistakes:
  - sql: |
      SELECT pa.name AS product_a, pb.name AS product_b, COUNT(*) AS orders
      FROM order_items a
      JOIN order_items b ON b.order_id = a.order_id AND b.product_id <> a.product_id
      JOIN orders o ON o.id = a.order_id
      JOIN products pa ON pa.id = a.product_id
      JOIN products pb ON pb.id = b.product_id
      WHERE o.status = 'paid'
      GROUP BY pa.id, pb.id
      HAVING COUNT(*) >= 3;
    why:
      vi: "Ra 18 dòng thay vì 9, mỗi cặp hiện hai lần theo hai chiều. `>` thay cho `<>` giữ lại một chiều."
      en: "18 rows instead of 9: every pair appears in both directions. `>` instead of `<>` keeps one."
  - sql: |
      SELECT pa.name AS product_a, pb.name AS product_b, COUNT(*) AS orders
      FROM order_items a
      JOIN order_items b ON b.order_id = a.order_id AND b.product_id > a.product_id
      JOIN orders o ON o.id = a.order_id
      JOIN products pa ON pa.id = a.product_id
      JOIN products pb ON pb.id = b.product_id
      GROUP BY pa.id, pb.id
      HAVING COUNT(*) >= 3;
    why:
      vi: "Ra 16 cặp thay vì 9. Đơn huỷ, hoàn tiền và chưa trả cũng được tính: thiếu điều kiện `status = 'paid'`."
      en: "16 pairs instead of 9. Cancelled, refunded and unpaid orders count too: the `status = 'paid'` condition is missing."
  - sql: |
      SELECT pa.name AS product_a, pb.name AS product_b, COUNT(*) AS orders
      FROM order_items a
      JOIN order_items b ON b.order_id = a.order_id AND b.id > a.id
      JOIN orders o ON o.id = a.order_id
      JOIN products pa ON pa.id = a.product_id
      JOIN products pb ON pb.id = b.product_id
      WHERE o.status = 'paid'
      GROUP BY pa.id, pb.id
      HAVING COUNT(*) >= 3;
    why:
      vi: "Có một cặp bị ngược: Earbuds đứng trước ThinkPad X1. Đang so `id` của dòng hàng, là thứ tự nhập vào đơn, thay vì `id` của sản phẩm."
      en: "One pair is reversed: Earbuds comes before ThinkPad X1. This compares the line item `id`, the order of entry, instead of the product `id`."
---
