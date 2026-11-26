---
title: "Lấy 3 đơn mới nhất của mỗi khách hàng (top-N mỗi nhóm) thế nào?"
level: mid
access: free
order: 180
tags: [sql-interview, window-function, lateral]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [window-function-vs-group-by, sql-second-highest-salary, composite-index-leftmost-prefix]
---

## Trả lời ngắn

Cách phổ biến: đánh số trong từng nhóm bằng `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC)` rồi lọc `rn <= 3` ở truy vấn ngoài. Khi số khách ít mà mỗi khách có rất nhiều đơn, `LATERAL` (PostgreSQL) với index `(customer_id, created_at DESC)` nhanh hơn nhiều vì chỉ đọc 3 entry mỗi khách.

## Giải thích sâu

```sql
-- Cách 1: window function (PostgreSQL, MySQL 8+)
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;

-- Cách 2: LATERAL, top-N per group qua index
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o
  WHERE o.customer_id = c.id
  ORDER BY created_at DESC LIMIT 3) o;
```

**Chọn cách nào:**

- Window function đọc *toàn bộ* bảng `orders` (hoặc phần được lọc), sort/partition rồi bỏ phần lớn. Tốt khi cần hầu hết khách và mỗi khách ít đơn.
- `LATERAL` + index `(customer_id, created_at DESC)` làm nested loop: mỗi khách một lần index seek, đọc 3 dòng rồi dừng. Tốt khi trang chỉ hiển thị 50 khách hoặc mỗi khách có hàng nghìn đơn. MySQL 8.0.14+ cũng hỗ trợ `LATERAL`.

**Chi tiết dễ sai:**

- Thêm `id DESC` vào `ORDER BY` làm cột phân định; hai đơn cùng `created_at` sẽ cho kết quả không ổn định.
- `ROW_NUMBER` cho đúng 3 dòng; `RANK`/`DENSE_RANK` có thể cho nhiều hơn khi đồng hạng — chọn theo yêu cầu.
- Không lọc `rn` ngay trong `WHERE` cùng cấp được vì window function tính sau `WHERE`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đưa ra cả hai cách và nói khi nào dùng cách nào là dấu hiệu mid/senior.
- PostgreSQL có `DISTINCT ON (customer_id)` cho trường hợp N = 1.
- Hỏi tiếp: "MySQL 5.7 thì sao?" → biến người dùng hoặc correlated subquery đếm số đơn mới hơn; nên nâng cấp.
- **Hiểu lầm thường gặp:** `GROUP BY customer_id ORDER BY created_at DESC LIMIT 3` — `LIMIT` áp dụng cho toàn bộ kết quả, không theo nhóm.
