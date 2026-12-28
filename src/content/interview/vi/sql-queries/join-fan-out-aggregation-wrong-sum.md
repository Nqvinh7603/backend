---
title: "JOIN gây fan-out làm SUM/COUNT sai là gì, và xử lý thế nào?"
level: mid
access: pro
order: 250
subtopic: joins-subqueries
tier: extended
tags: [join, aggregation]
posts: [database-erd-join-group-by, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, sql-join-types-inner-left-self, when-to-denormalize-sql-schema]
quiz:
  question: "Đơn 1 có 3 `order_item` và 2 `payment`. Join đơn với cả hai bảng rồi `SUM(payment.amount)`. Kết quả sai thế nào?"
  options:
    - "Không sai, vì `SUM` tự bỏ qua dòng bị lặp"
    - "Tổng thanh toán bị nhân 2"
    - "Đơn bị loại khỏi kết quả vì join hai bảng con"
    - "Tổng thanh toán bị nhân 3"
  answer: 3
  why: "Join tạo 3 × 2 = 6 dòng, mỗi payment xuất hiện 3 lần (một lần cho mỗi item) nên tổng bị nhân 3. Sửa bằng cách gộp từng nhánh trước rồi mới join; `DISTINCT` không sửa được `SUM`."
  wrong:
    - "`SUM` cộng mọi dòng mà join sinh ra, kể cả dòng lặp. Nó không tự khử trùng."
    - "Mỗi payment lặp theo số item, tức 3 lần. Nhân 2 là chuyện của tổng item, vì mỗi item lặp theo 2 payment."
    - "Đơn có dòng khớp ở cả hai bảng nên không bị loại. Join cho ra 3 × 2 = 6 dòng."
---

## Trả lời ngắn

Join một dòng cha với hai bảng con cùng lúc thì ra m × n dòng, nên `SUM` và `COUNT` cộng lặp. Gộp từng bảng con về một dòng cho mỗi cha rồi mới join.

```mermaid
flowchart TD
  O["1 đơn hàng"] -->|"JOIN"| I["3 order_item"]
  O -->|"JOIN"| P["2 payment"]
  I --> X["3 × 2 = 6 dòng<br/>SUM bị nhân"]
  P --> X
```

**3 ý phải nói:**

1. Hai nhánh con cho ra m × n dòng.
2. Gộp từng nhánh trước, join sau.
3. `DISTINCT` không sửa được `SUM`.

## 1. Đơn thu 600.000 đồng nhưng `SUM` ra 1.800.000

Khách trả đơn 1 làm hai lần, 400.000 và 200.000 đồng. Đơn này có 3 dòng `order_item`. Câu dưới đây ghép mỗi item với mỗi payment, nên mỗi payment xuất hiện ba lần:

```sql
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id   -- 3 dòng
JOIN payment   p ON p.order_id = o.id    -- 2 dòng → 6 dòng
GROUP BY o.id;   -- SUM(i) bị nhân 2, SUM(p) bị nhân 3
```

Câu này không báo lỗi gì, `GROUP BY` lại gom hết về một dòng nên nhìn kết quả khó nhận ra.

## 2. Gộp từng bảng con trong CTE rồi mới join

```sql
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment GROUP BY order_id)
SELECT o.id, COALESCE(i.s, 0), COALESCE(p.s, 0)
FROM orders o LEFT JOIN items i ON i.order_id = o.id LEFT JOIN pays p ON p.order_id = o.id;
```

Lúc join, mỗi nhánh chỉ còn một dòng cho một đơn nên không có gì để nhân lên. `LEFT JOIN` giữ lại đơn chưa thanh toán, `COALESCE` đổi `NULL` của nó thành 0.

## 3. Dữ liệu test phải có nhiều dòng con ở cả hai bảng

Đơn mẫu có một item và một payment thì 1 × 1 vẫn bằng 1, test xanh dù câu SQL sai. Tạo đơn có 3 item và 2 payment rồi kiểm cả hai tổng. Khi soi một câu có sẵn, bỏ `GROUP BY` và đếm dòng trước và sau từng `JOIN`; số dòng tăng ngoài dự tính là có fan-out.

## Câu hỏi nối tiếp

- **`SUM(DISTINCT amount)` có sửa được không?** Không. Hai khoản cùng số tiền sẽ bị tính một lần.
- **Đếm số chương và số bài trong một câu?** `COUNT(DISTINCT ch.id)` cho chương, `COUNT(l.id)` cho bài.
- **Bẫy:** Thêm `DISTINCT` vào `SELECT` để hết trùng. `DISTINCT` chạy sau khi `SUM` đã cộng xong, nên tổng vẫn sai như cũ.
