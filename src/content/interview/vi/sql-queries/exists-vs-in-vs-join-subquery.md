---
title: "Lọc theo bảng khác nên dùng EXISTS, IN hay JOIN? Correlated subquery có luôn chậm không?"
level: mid
access: pro
order: 160
tags: [subquery, join, performance]
posts: [join-algorithm-va-partition, cte-de-quy-window-function-va-bang-tam]
related: [sql-null-pitfalls-not-in-avg, cte-vs-subquery-materialization, join-algorithms-nested-loop-hash-merge]
---

## Trả lời ngắn

Chọn theo ngữ nghĩa trước: cần cột của bảng kia thì `JOIN`; chỉ cần kiểm tra "có tồn tại" thì `EXISTS` hoặc `IN` (semi-join, không nhân dòng); kiểm tra "không tồn tại" thì `NOT EXISTS` (an toàn với NULL). Optimizer hiện đại của PostgreSQL và MySQL 8 thường viết lại cả ba thành cùng một plan, nên correlated subquery không mặc nhiên chậm.

## Giải thích sâu

```sql
-- Khách có ít nhất một đơn trong 2024
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o
              WHERE o.customer_id = c.id AND o.created_at >= '2024-01-01');
```

Viết bằng `JOIN` sẽ trả mỗi khách nhiều lần (một lần mỗi đơn) và phải thêm `DISTINCT` — vừa tốn sort/hash vừa dễ che lỗi. `EXISTS`/`IN` dừng ngay khi tìm thấy dòng đầu tiên.

**Correlated subquery:** về ngữ nghĩa là "chạy lại cho mỗi dòng ngoài", nhưng planner thường chuyển `EXISTS`/`IN` thành semi-join (hash hoặc nested loop có index). Nó *thật sự* chậm khi:

- Là subquery vô hướng trong `SELECT` mà không có index trên cột tương quan → mỗi dòng một lần quét.
- MySQL 5.x với `IN (subquery)` (trước khi có semi-join optimization) — lý do của lời khuyên cũ "luôn đổi IN thành JOIN".
- Có aggregate hoặc `LIMIT` bên trong làm planner không flatten được.

Cách quyết định viết lại: đọc `EXPLAIN ANALYZE`. Nếu thấy `SubPlan` với `loops` = số dòng ngoài và mỗi loop quét nhiều, viết lại thành join với tập đã tổng hợp, `LATERAL` có index, hoặc window function. Nếu thấy `Hash Semi Join`/`Nested Loop Semi Join`, cứ giữ cho dễ đọc.

## Mẹo trả lời / Câu hỏi nối tiếp

- `IN (danh sách hằng)` dài hàng chục nghìn phần tử từ Java: dùng `= ANY(?)` với array hoặc bảng tạm.
- Hỏi tiếp: "Anti-join nào nhanh nhất?" → `NOT EXISTS` và `LEFT JOIN ... IS NULL` thường cùng plan; tránh `NOT IN`.
- Nhắc "đo bằng plan, không theo tin đồn" là thái độ senior.
- **Hiểu lầm thường gặp:** "subquery luôn chậm hơn JOIN" — là kinh nghiệm từ MySQL đời cũ, không còn đúng chung.
