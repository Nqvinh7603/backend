---
title: "Thứ tự thực thi logic của câu SELECT là gì? Vì sao không dùng alias của SELECT trong WHERE được?"
level: junior
access: free
order: 90
tags: [sql-basics, query-execution]
posts: [database-erd-join-group-by, sql-chay-the-nao-va-execution-plan]
related: [where-vs-having-group-by, window-function-vs-group-by, explain-vs-explain-analyze]
---

## Trả lời ngắn

Thứ tự logic là `FROM`/`JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT/OFFSET`. Alias được tạo ở bước `SELECT`, mà `WHERE` chạy trước đó nên chưa "thấy" alias; `ORDER BY` chạy sau nên dùng được.

## Giải thích sâu

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  (lọc dòng)
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  (lọc nhóm)
ORDER BY total DESC                           -- 6  (alias OK)
LIMIT 10;                                     -- 7
```

Hệ quả cần nhớ:

- `WHERE total > 1000` lỗi; phải lặp biểu thức, dùng `HAVING`, hoặc bọc trong subquery/CTE rồi lọc ở ngoài.
- Window function (`ROW_NUMBER() OVER ...`) được tính ở bước `SELECT`, nên không thể đặt trong `WHERE`; muốn lọc "top N mỗi nhóm" phải bọc subquery.
- MySQL và PostgreSQL nới lỏng: cho dùng alias trong `GROUP BY`/`HAVING`. Đây là mở rộng, không phải chuẩn.
- `LIMIT` áp dụng cuối cùng, nên `ORDER BY` không xác định (thiếu cột phân định) sẽ cho kết quả phân trang không ổn định.

Đây là thứ tự **logic**, quy định ngữ nghĩa. Optimizer được tự do thực thi **vật lý** khác (đẩy điều kiện xuống sớm, dùng index để bỏ sort, join theo thứ tự khác) miễn kết quả không đổi. Muốn biết thực tế chạy thế nào thì xem `EXPLAIN`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Điều kiện nên đặt ở `WHERE` hay `HAVING`?" → không phụ thuộc aggregate thì đặt `WHERE` để lọc sớm.
- Phân biệt thứ tự logic và kế hoạch vật lý là điểm ghi điểm.
- `ORDER BY` luôn cần cột phân định duy nhất (thêm `id`) khi phân trang.
- **Hiểu lầm thường gặp:** database chạy đúng theo thứ tự chữ viết trong câu SQL — optimizer thường sắp xếp lại hoàn toàn.
