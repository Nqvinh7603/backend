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

Chọn theo **ý nghĩa** trước: cần cột của bảng kia thì `JOIN`; chỉ cần biết "có tồn tại" thì `EXISTS` hoặc `IN` (**semi-join**, không nhân dòng); "không tồn tại" thì `NOT EXISTS` (an toàn với NULL). PostgreSQL và MySQL 8 thường viết lại cả ba thành **cùng một plan**, nên correlated subquery không mặc nhiên chậm.

## 1. Khi nào dùng cái nào?

| Cần gì | Viết | Lý do |
|---|---|---|
| Lấy cột của bảng kia | `JOIN` | Cần dữ liệu hai bên |
| Kiểm "có ít nhất một" | `EXISTS` / `IN` | Dừng ở dòng khớp đầu, không nhân dòng |
| Kiểm "không có" | `NOT EXISTS` | `NOT IN` sai khi có NULL |

## 2. Vì sao không dùng `JOIN` để kiểm tồn tại?

```sql
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o
              WHERE o.customer_id = c.id AND o.created_at >= '2024-01-01');
-- Mỗi khách xuất hiện một lần
```

Viết bằng `JOIN` thì mỗi khách lặp lại **một lần cho mỗi đơn**, phải thêm `DISTINCT`: tốn sort/hash và dễ che lỗi.

## 3. Correlated subquery có chậm không?

Về ý nghĩa là "chạy lại cho mỗi dòng ngoài", nhưng planner thường đổi `EXISTS`/`IN` thành semi-join. Nó **thật sự chậm** khi:

- Là **subquery vô hướng trong `SELECT`** mà cột tương quan không có index.
- Chạy trên **MySQL 5.x** với `IN (subquery)`: nguồn gốc lời khuyên cũ "luôn đổi IN thành JOIN".
- Có **aggregate hoặc `LIMIT`** bên trong làm planner không làm phẳng được.

## 4. Quyết định viết lại thế nào?

Đọc `EXPLAIN ANALYZE`:

- Thấy `SubPlan` với `loops` = số dòng ngoài, mỗi lần quét nhiều: viết lại thành join với tập đã gộp, `LATERAL` có index, hoặc window function.
- Thấy `Hash Semi Join` / `Nested Loop Semi Join`: cứ giữ cho dễ đọc.

## Tóm tắt

- Cần cột: `JOIN`. Kiểm tồn tại: `EXISTS`/`IN`. Kiểm không tồn tại: `NOT EXISTS`.
- Semi-join không nhân dòng, không cần `DISTINCT`.
- Optimizer hiện đại thường cho cùng plan.
- Quyết định bằng plan (`SubPlan` vs `Semi Join`), không bằng tin đồn.

## Câu hỏi nối tiếp

- **`IN` với hàng chục nghìn hằng số từ Java thì sao?** Dùng `= ANY(?)` với một array, hoặc bảng tạm.
- **Anti-join nào nhanh nhất?** `NOT EXISTS` và `LEFT JOIN ... IS NULL` thường cùng plan; tránh `NOT IN`.
- **Subquery có những loại nào?** Scalar, row, column, table; correlated hay không là chuyện khác: xem câu về các loại subquery.
- **Bẫy:** "Subquery luôn chậm hơn JOIN." Đó là kinh nghiệm từ MySQL đời cũ.
