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

**Fan-out**: join dòng cha với **hai bảng con cùng lúc** thì mỗi dòng cha bị nhân **m × n** lần, `SUM` và `COUNT` **sai**. Sửa: **gộp từng nhánh** trước rồi mới join.

```mermaid
flowchart TD
  O["1 đơn hàng"] -->|"JOIN"| I["3 order_item"]
  O -->|"JOIN"| P["2 payment"]
  I --> X["3 × 2 = 6 dòng<br/>SUM bị nhân"]
  P --> X
```



**3 ý phải nói:**

1. Hai nhánh con: nhân m × n.
2. Gộp từng nhánh trước.
3. `DISTINCT` không sửa `SUM`.

## 1. Sai ở đâu?

Giống chụp ảnh nhóm: 3 bạn nam và 2 bạn nữ ghép cặp thì ra 6 ảnh; đếm người qua ảnh là đếm sai.

```sql
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id   -- 3 dòng
JOIN payment   p ON p.order_id = o.id    -- 2 dòng → 6 dòng
GROUP BY o.id;   -- SUM(i) bị nhân 2, SUM(p) bị nhân 3
```

## 2. Sửa thế nào?

```sql
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment GROUP BY order_id)
SELECT o.id, COALESCE(i.s, 0), COALESCE(p.s, 0)
FROM orders o LEFT JOIN items i ON i.order_id = o.id LEFT JOIN pays p ON p.order_id = o.id;
```

Mỗi nhánh chỉ còn một dòng cho mỗi đơn trước khi join.

## 3. Phát hiện thế nào?

- So số dòng **trước và sau** join; tăng ngoài dự kiến là có fan-out.
- Test với dữ liệu có **nhiều con ở cả hai nhánh**; mỗi nhánh một con sẽ che lỗi.

## Câu hỏi nối tiếp

- **`SUM(DISTINCT amount)` có sửa được?** Không; hai khoản cùng số tiền bị gộp làm một.
- **Đếm số chương và số bài trong một câu?** `COUNT(DISTINCT ch.id)` cho chương, `COUNT(l.id)` cho bài.
- **Bẫy:** "Thêm `DISTINCT` vào `SELECT` là hết trùng." Tổng đã sai trước khi `DISTINCT` chạy.
