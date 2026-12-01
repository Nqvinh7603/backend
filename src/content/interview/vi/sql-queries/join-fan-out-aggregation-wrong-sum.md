---
title: "JOIN gây fan-out làm SUM/COUNT sai là gì, và xử lý thế nào?"
level: mid
access: pro
order: 250
subtopic: joins-subqueries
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
---

## Trả lời ngắn

**Fan-out** (nhân dòng) xảy ra khi join một dòng cha với **hai bảng con 1–N cùng lúc**: mỗi dòng cha bị nhân m × n lần, nên `SUM` và `COUNT` bị **nhân sai**. Sửa: **gộp từng nhánh riêng** trước, rồi mới join.

```mermaid
flowchart TD
  O["1 đơn hàng"] -->|"JOIN"| I["3 order_item"]
  O -->|"JOIN"| P["2 payment"]
  I --> X["3 × 2 = 6 dòng<br/>SUM bị nhân"]
  P --> X
```

**3 ý phải nói:**

1. Join cha với **hai nhánh 1–N** cùng lúc: mỗi dòng cha bị nhân **m × n**, `SUM`/`COUNT` sai.
2. Sửa chuẩn: **gộp từng nhánh trước** (subquery/CTE), rồi mới join các kết quả đã gộp.
3. **`COUNT(DISTINCT)` sửa được đếm, không sửa được `SUM`**; test bằng dữ liệu có nhiều con ở mọi nhánh.

## 1. Sai ở đâu?

Đơn hàng có 3 `order_item` và 2 `payment`. Join cả hai ra **6 dòng**:

```sql
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id
JOIN payment   p ON p.order_id = o.id
GROUP BY o.id;
-- SUM(i.amount) bị nhân 2, SUM(p.amount) bị nhân 3
```

## 2. Sửa thế nào?

```sql
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment    GROUP BY order_id)
SELECT o.id, COALESCE(i.s, 0) AS item_total, COALESCE(p.s, 0) AS paid
FROM orders o
LEFT JOIN items i ON i.order_id = o.id
LEFT JOIN pays  p ON p.order_id = o.id;
```

Mỗi nhánh còn **một dòng mỗi đơn** trước khi join.

## 3. Có cách nào khác?

| Cách | Khi nào |
|---|---|
| Subquery vô hướng / `LATERAL` từng nhánh | Lọc ít đơn và có index trên `order_id` |
| `COUNT(DISTINCT child.id)` | Chỉ sửa được **đếm** |
| `SUM(DISTINCT amount)` | **Sai**: gộp các số tiền trùng nhau |

Cột của chính bảng cha (ví dụ `orders.shipping_fee`) sau khi join con cũng bị nhân, phải tính ở cấp cha.

## 4. Phát hiện fan-out thế nào?

- So `COUNT(*)` **trước và sau** join; số dòng tăng ngoài dự kiến là có fan-out.
- Viết test với dữ liệu có **nhiều con ở cả hai nhánh**; dữ liệu test mỗi nhánh một con sẽ che lỗi.

## Câu hỏi nối tiếp

- **Đếm số chương và số bài mỗi khoá trong một câu?** `COUNT(DISTINCT ch.id)` cho chương, `COUNT(l.id)` cho bài.
- **"Grain" là gì?** Mỗi dòng ở một bước truy vấn đại diện cho cái gì; giữ grain rõ ràng là cách tránh fan-out.
- **Bẫy:** "Thêm `DISTINCT` vào `SELECT` là hết trùng." Tổng đã sai trước khi `DISTINCT` chạy.
