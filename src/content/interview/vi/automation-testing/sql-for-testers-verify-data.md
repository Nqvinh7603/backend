---
title: "Tester dùng SQL để làm gì? Viết query kiểm dữ liệu sau một thao tác và tìm bản ghi mồ côi thế nào?"
level: mid
access: pro
order: 240
subtopic: test-design
tags: [sql, data-verification, join, manual-testing]
related: [black-white-grey-box-testing, writing-good-bug-report, rest-assured-api-vs-ui-tests]
quiz:
  question: "Cần tìm order_items không còn order cha (order bị xoá mà item còn lại). Query nào đúng?"
  options:
    - "SELECT * FROM order_items i JOIN orders o ON o.id = i.order_id"
    - "SELECT * FROM order_items i LEFT JOIN orders o ON o.id = i.order_id WHERE o.id IS NULL"
    - "SELECT * FROM orders WHERE id IS NULL"
    - "SELECT COUNT(*) FROM order_items"
  answer: 1
  why: "LEFT JOIN giữ mọi item, cột của order là NULL khi không tìm thấy cha. Lọc o.id IS NULL ra đúng các item mồ côi. INNER JOIN chỉ giữ dòng có cặp nên không bao giờ thấy chúng."
  wrong:
    - "`JOIN` thường chỉ giữ item có order khớp, nên item mồ côi bị loại khỏi kết quả."
    - "`id` là khoá chính nên không bao giờ NULL, query này luôn rỗng. Và nó cũng không nhìn tới `order_items`."
    - "Query này chỉ đếm tổng số item, không cho biết item nào mất order cha."
---

## Trả lời ngắn

Màn hình báo thành công chưa chắc dữ liệu đúng. SQL giúp **kiểm dữ liệu sau thao tác** và **tìm dữ liệu sai** như bản ghi mồ côi, trùng lặp.

| Việc | Query |
|---|---|
| Kiểm đơn vừa tạo | `WHERE code = 'ORD-981'` |
| Bản ghi mồ côi | `LEFT JOIN ... WHERE cha.id IS NULL` |
| Trùng lặp | `GROUP BY ... HAVING COUNT(*) > 1` |
| Tổng tiền khớp | `SUM(items)` so với `orders.total` |

**3 ý phải nói:**

1. Kiểm cả dữ liệu, không chỉ màn hình.
2. LEFT JOIN + IS NULL tìm bản ghi mồ côi.
3. Chỉ đọc trên môi trường test.

## 1. Kiểm sau khi đặt hàng

Như kiểm tiền thật trong két, không chỉ nhìn màn hình máy tính tiền.

```sql
SELECT o.status, o.total, SUM(i.price * i.qty) AS items_total
FROM orders o JOIN order_items i ON i.order_id = o.id
WHERE o.code = 'ORD-981'
GROUP BY o.status, o.total;
```

## 2. Tìm dữ liệu sai

```sql
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;   -- email trùng
```

Item mồ côi: `LEFT JOIN orders` rồi lọc `o.id IS NULL`.

## Câu hỏi nối tiếp

- **Có được sửa DB để tạo dữ liệu?** Chỉ trên môi trường riêng, có script; tốt hơn tạo qua API.
- **Production?** Chỉ đọc, qua bản sao, theo quy định truy cập.
- **Bẫy:** dùng INNER JOIN để tìm bản ghi thiếu cha. INNER JOIN bỏ đúng những dòng cần tìm.
