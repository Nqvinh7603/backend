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

Màn hình báo thành công chưa chắc dữ liệu đúng. Tester dùng SQL để kiểm dữ liệu sau thao tác và tìm bản ghi sai.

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

## 1. Kiểm tổng tiền đơn hàng bằng SQL

Trang web vừa hiện "Đặt hàng thành công". Query dưới đây lấy trạng thái đơn, tổng tiền đã lưu, và tổng tính lại từ từng món:

```sql
SELECT o.status, o.total, SUM(i.price * i.qty) AS items_total
FROM orders o JOIN order_items i ON i.order_id = o.id
WHERE o.code = 'ORD-981'
GROUP BY o.status, o.total;
```

Hai số tổng phải bằng nhau; đơn có phí ship hay giảm giá thì tính thêm phần đó. Nếu query không trả dòng nào, có thể đơn đã lưu mà món hàng thì không, vì `JOIN` chỉ giữ đơn có món khớp.

## 2. Tìm bản ghi mồ côi bằng `LEFT JOIN`

Bảng `order_items` thiếu khoá ngoại thì xoá đơn xong món hàng vẫn còn, thành bản ghi mồ côi. Để tìm, bắt đầu từ bảng con: `FROM order_items i LEFT JOIN orders o ON o.id = i.order_id WHERE o.id IS NULL`.

`LEFT JOIN` giữ lại mọi món hàng. Món nào mất đơn thì các cột của `orders` là NULL, điều kiện cuối lọc ra chúng.

## 3. Tìm email trùng bằng `GROUP BY`

Bấm đăng ký hai lần thật nhanh rồi chạy:

```sql
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;   -- email trùng
```

Có dòng hiện ra thì báo bug: cột `email` cần ràng buộc unique.

## Câu hỏi nối tiếp

- **Có được sửa DB để tạo dữ liệu?** Chỉ trên môi trường riêng, có script. Tạo qua API tốt hơn vì dữ liệu đi qua đúng luật nghiệp vụ.
- **Production?** Chỉ đọc, qua bản sao, theo quy định truy cập.
- **Bẫy:** Tìm bản ghi thiếu cha bằng INNER JOIN thì không bao giờ thấy chúng, và bạn sẽ báo dữ liệu sạch trong khi nó đang hỏng.
