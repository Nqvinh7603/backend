---
title: "NULL trong SQL có những bẫy gì? Vì sao NOT IN có thể trả về rỗng?"
level: mid
access: free
order: 140
tags: [null, sql-basics]
posts: [database, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, exists-vs-in-vs-join-subquery, left-join-filter-on-vs-where]
---

## Trả lời ngắn

SQL dùng logic ba giá trị: so sánh với NULL cho UNKNOWN chứ không phải TRUE/FALSE, và `WHERE` chỉ giữ TRUE. Vì vậy `x NOT IN (1, 2, NULL)` không bao giờ TRUE, nên nếu subquery trả về dù chỉ một NULL, `NOT IN` cho kết quả rỗng. Hàm tổng hợp như `AVG`, `SUM`, `COUNT(col)` bỏ qua NULL, dễ làm sai con số.

## Giải thích sâu

```sql
-- Rỗng nếu có order nào customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);

-- An toàn
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

`id NOT IN (a, b, NULL)` = `id <> a AND id <> b AND id <> NULL` → vế cuối UNKNOWN → cả biểu thức không thể TRUE. `NOT EXISTS` không có vấn đề này và optimizer chuyển nó thành anti-join hiệu quả.

**Các bẫy khác:**

- `WHERE col = NULL` luôn rỗng; phải dùng `IS NULL`. PostgreSQL có `IS DISTINCT FROM` để so sánh NULL-safe, MySQL có `<=>`.
- `AVG(score)` với điểm `10, NULL, 6` cho 8 (chia 2), không phải 5.33. Nếu NULL nghĩa là 0 điểm thì `AVG(COALESCE(score, 0))`.
- **Tính phần trăm:** `completed / total * 100` với hai số nguyên trả về 0 do chia nguyên; `total = 0` gây lỗi chia cho 0. Viết `ROUND(100.0 * completed / NULLIF(total, 0), 1)` và `COALESCE` khi cần.
- `col <> 'X'` không trả về các dòng có `col IS NULL`.
- `ORDER BY` xếp NULL cuối khi tăng dần ở PostgreSQL nhưng đầu ở MySQL; dùng `NULLS LAST` cho rõ.
- `NULL || 'abc'` ra NULL trong PostgreSQL; `CONCAT` thì bỏ qua NULL.

Cách phòng tốt nhất: khai báo `NOT NULL` cho mọi cột không có lý do hợp lệ để rỗng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Unique index với nhiều NULL?" → được phép, vì NULL không bằng NULL.
- Nhắc `NULLIF` để tránh chia cho 0 là mẹo thực dụng.
- Giải thích được bằng logic ba giá trị thay vì "nó lạ vậy" là ghi điểm.
- **Hiểu lầm thường gặp:** `NOT IN` và `NOT EXISTS` luôn tương đương — chỉ khi cột không có NULL.
