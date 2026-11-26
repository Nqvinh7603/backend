---
title: "JOIN gây fan-out làm SUM/COUNT sai là gì, và xử lý thế nào?"
level: mid
access: pro
order: 150
tags: [join, aggregation]
posts: [database-erd-join-group-by, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, sql-join-types-inner-left-self, when-to-denormalize-sql-schema]
---

## Trả lời ngắn

Fan-out xảy ra khi join một dòng cha với hai (hoặc nhiều) bảng con 1–N cùng lúc: mỗi dòng cha bị nhân lên m × n lần, nên `SUM` và `COUNT` trên bảng cha hoặc một nhánh con bị nhân sai. Cách sửa chuẩn là tổng hợp từng nhánh riêng trong subquery/CTE rồi mới join kết quả đã gộp.

## Giải thích sâu

Đơn hàng có 3 `order_item` và 2 `payment`. Join cả hai cho 6 dòng:

```sql
-- SAI: tổng item bị nhân 2, tổng payment bị nhân 3
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id
JOIN payment   p ON p.order_id = o.id
GROUP BY o.id;

-- ĐÚNG: gộp từng nhánh trước
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment    GROUP BY order_id)
SELECT o.id, COALESCE(i.s,0) AS item_total, COALESCE(p.s,0) AS paid
FROM orders o
LEFT JOIN items i ON i.order_id = o.id
LEFT JOIN pays  p ON p.order_id = o.id;
```

Các cách khác:

- **Subquery vô hướng / `LATERAL`** cho từng nhánh: dễ đọc, hiệu quả khi lọc ít đơn và có index trên `order_id`.
- **`COUNT(DISTINCT child.id)`** sửa được phép đếm, nhưng `SUM(DISTINCT amount)` là sai (gộp số tiền trùng nhau).
- Với `SUM` trên chính bảng cha (ví dụ `orders.shipping_fee`) sau khi join con, cũng phải tổng hợp ở cấp cha trước.

Cách phát hiện: so `COUNT(*)` trước và sau join; nếu số dòng tăng ngoài dự kiến là có fan-out. Viết test với dữ liệu có nhiều con ở *cả hai* nhánh — dữ liệu test chỉ có một con mỗi nhánh sẽ che lỗi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ví dụ quen thuộc: đếm số chương và số bài mỗi khoá trong một câu → `COUNT(DISTINCT ch.id)` và `COUNT(l.id)`.
- Senior: hiểu "grain" (mỗi dòng đại diện cho cái gì) của mỗi bước truy vấn.
- Báo cáo tài chính sai vì fan-out là lỗi production rất thật; nhắc test dữ liệu nhiều-nhiều.
- **Hiểu lầm thường gặp:** "thêm `DISTINCT` vào `SELECT` là hết trùng" — kết quả tổng hợp đã sai trước khi `DISTINCT` chạy.
