---
order: 23
difficulty: medium
minutes: 12
access: pro
kind: write
orderMatters: false
tables: [users, orders]
title:
  vi: "Xếp hạng khách theo số đơn trong từng quốc gia"
  en: "Rank customers by orders within each country"
prompt:
  vi: |
    Đội marketing tặng quà cho khách mua nhiều nhất ở mỗi nước. Khách có cùng số đơn phải cùng hạng.

    **Yêu cầu**

    Đếm số đơn `paid` của từng khách, rồi xếp hạng trong từng quốc gia, nhiều đơn đứng trước. Cùng số đơn thì **cùng hạng**, và hạng sau đó nhảy cóc: hai người hạng 1 thì người kế tiếp là hạng 3.

    Bỏ qua khách chưa khai quốc gia và khách không có đơn `paid` nào.

    **Đầu ra**

    - Cột: `country`, `user_id`, `paid_orders`, `rank`.
  en: |
    Marketing sends a gift to the customers who buy most in each country. Customers with the same number of orders must share a rank.

    **Task**

    Count each customer's `paid` orders, then rank customers within their country, most orders first. Equal counts get the **same rank**, and the next rank skips: after two people at rank 1 comes rank 3.

    Leave out customers with no country and customers with no `paid` order.

    **Output**

    - Columns: `country`, `user_id`, `paid_orders`, `rank`.
hints:
  - vi: "Làm hai bước: đếm đơn của từng khách trong một CTE, rồi xếp hạng kết quả đó."
    en: "Take two steps: count orders per customer in a CTE, then rank that result."
  - vi: "Mỗi nước có bảng hạng riêng: `OVER (PARTITION BY country ORDER BY paid_orders DESC)`."
    en: "Each country has its own ranking: `OVER (PARTITION BY country ORDER BY paid_orders DESC)`."
  - vi: "Có ba hàm: `ROW_NUMBER` cho 1, 2, 3; `DENSE_RANK` cho 1, 1, 2; `RANK` cho 1, 1, 3. Đề cần kiểu cuối."
    en: "There are three functions: `ROW_NUMBER` gives 1, 2, 3; `DENSE_RANK` gives 1, 1, 2; `RANK` gives 1, 1, 3. The task wants the last one."
solution: |
  WITH paid AS (
    SELECT u.country, u.id AS user_id, COUNT(*) AS paid_orders
    FROM users u
    JOIN orders o ON o.user_id = u.id
    WHERE o.status = 'paid' AND u.country IS NOT NULL
    GROUP BY u.country, u.id
  )
  SELECT country, user_id, paid_orders,
         RANK() OVER (PARTITION BY country ORDER BY paid_orders DESC) AS rank
  FROM paid;
explain:
  vi: |
    `RANK`, `DENSE_RANK` và `ROW_NUMBER` chỉ khác nhau khi có giá trị bằng nhau. Với `RANK`, hạng của một người bằng số người đứng trên cộng 1, nên sau nhóm đồng hạng thì hạng nhảy cóc.
  en: |
    `RANK`, `DENSE_RANK` and `ROW_NUMBER` differ only when values are equal. With `RANK`, a person's rank is the number of people above plus 1, so it skips after a tie.
mistakes:
  - sql: |
      WITH paid AS (
        SELECT u.country, u.id AS user_id, COUNT(*) AS paid_orders
        FROM users u
        JOIN orders o ON o.user_id = u.id
        WHERE o.status = 'paid' AND u.country IS NOT NULL
        GROUP BY u.country, u.id
      )
      SELECT country, user_id, paid_orders,
             ROW_NUMBER() OVER (PARTITION BY country ORDER BY paid_orders DESC, user_id) AS rank
      FROM paid;
    why:
      vi: "Ba khách ở SG đều có 1 đơn nhưng ra hạng 1, 2, 3. `ROW_NUMBER` luôn đánh số khác nhau, kể cả khi số đơn bằng nhau."
      en: "The three SG customers all have 1 order but get ranks 1, 2 and 3. `ROW_NUMBER` always gives different numbers, even for equal counts."
  - sql: |
      WITH paid AS (
        SELECT u.country, u.id AS user_id, COUNT(*) AS paid_orders
        FROM users u
        JOIN orders o ON o.user_id = u.id
        WHERE o.status = 'paid' AND u.country IS NOT NULL
        GROUP BY u.country, u.id
      )
      SELECT country, user_id, paid_orders,
             DENSE_RANK() OVER (PARTITION BY country ORDER BY paid_orders DESC) AS rank
      FROM paid;
    why:
      vi: "Ở TH, khách 8 và 17 ra hạng 2 thay vì 3. Đã có hai người hạng 1 ở trên, còn `DENSE_RANK` không nhảy cóc sau nhóm đồng hạng."
      en: "In TH, customers 8 and 17 get rank 2 instead of 3. Two people already share rank 1, and `DENSE_RANK` does not skip after a tie."
  - sql: |
      WITH paid AS (
        SELECT u.country, u.id AS user_id, COUNT(*) AS paid_orders
        FROM users u
        JOIN orders o ON o.user_id = u.id
        WHERE o.status = 'paid' AND u.country IS NOT NULL
        GROUP BY u.country, u.id
      )
      SELECT country, user_id, paid_orders,
             RANK() OVER (ORDER BY paid_orders DESC) AS rank
      FROM paid;
    why:
      vi: "Khách ở SG ra hạng 10 dù không ai trong nước mua nhiều hơn. Thiếu `PARTITION BY country`, nên cả bảng chung một bảng hạng."
      en: "SG customers get rank 10 although nobody in their country buys more. Without `PARTITION BY country`, all countries share one ranking."
  - sql: |
      WITH paid AS (
        SELECT u.country, u.id AS user_id, COUNT(*) AS paid_orders
        FROM users u
        JOIN orders o ON o.user_id = u.id
        WHERE u.country IS NOT NULL
        GROUP BY u.country, u.id
      )
      SELECT country, user_id, paid_orders,
             RANK() OVER (PARTITION BY country ORDER BY paid_orders DESC) AS rank
      FROM paid;
    why:
      vi: "Có 32 dòng thay vì 28, và khách 33 ở SG có 2 đơn thay vì 1. Đơn `pending`, `cancelled`, `refunded` cũng đang được đếm."
      en: "There are 32 rows instead of 28, and customer 33 in SG has 2 orders instead of 1. `pending`, `cancelled` and `refunded` orders are counted too."
---
