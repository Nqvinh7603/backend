---
title: "Lưu cây danh mục trong database và lấy toàn bộ cây con thế nào?"
level: mid
access: free
order: 220
tags: [cte, recursive, hierarchy]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [cte-vs-subquery-materialization, many-to-many-relationship-erd]
---

## Trả lời ngắn

Cách đơn giản nhất là adjacency list: mỗi dòng có `parent_id` trỏ tới cha, rồi dùng recursive CTE (`WITH RECURSIVE`) để duyệt xuống toàn bộ cây con. Khi cây đọc rất nhiều mà ít thay đổi, có thể dùng materialized path (`ltree` trong PostgreSQL), closure table hoặc nested set để đọc nhanh hơn, đổi lại ghi phức tạp hơn.

## Giải thích sâu

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id, name, 1 AS depth, ARRAY[id] AS path
  FROM category WHERE id = 10                  -- anchor
  UNION ALL
  SELECT c.id, c.parent_id, c.name, s.depth + 1, s.path || c.id
  FROM category c JOIN sub s ON c.parent_id = s.id   -- recursive step
  WHERE NOT c.id = ANY(s.path) AND s.depth < 20      -- chống vòng lặp
)
SELECT * FROM sub ORDER BY path;
```

Cơ chế: chạy phần anchor, rồi lặp phần đệ quy trên các dòng mới sinh ở vòng trước cho đến khi không còn dòng mới. Cần index trên `parent_id`, nếu không mỗi vòng là một lần quét bảng. PostgreSQL 14+ có cú pháp `CYCLE ... SET is_cycle` và `SEARCH DEPTH FIRST BY`.

| Mô hình | Đọc cây con | Di chuyển nhánh | Ghi chú |
|---|---|---|---|
| Adjacency list | Recursive CTE | Sửa 1 dòng | Mặc định nên dùng |
| Materialized path | `path LIKE '1/5/%'` hoặc `ltree` | Sửa cả nhánh | Đọc rất nhanh |
| Closure table | Join một bảng | Xoá/chèn nhiều dòng | Truy vấn tổ tiên/con cháu linh hoạt |
| Nested set | Range `lft..rgt` | Đánh số lại nửa cây | Hầu như không còn đáng dùng |

Với danh mục vài nghìn node, có thể load cả cây vào bộ nhớ ứng dụng và cache — đơn giản hơn mọi mô hình trên.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc chống vòng lặp và giới hạn độ sâu cho thấy kinh nghiệm thực tế.
- Hỏi tiếp: "Lấy breadcrumb (tổ tiên) thì sao?" → đệ quy theo chiều ngược `c.id = s.parent_id`.
- Recursive CTE cũng dùng để sinh dãy ngày, duyệt đồ thị quan hệ.
- **Hiểu lầm thường gặp:** gọi đệ quy từ Java, mỗi tầng một query — sinh N+1 query; một recursive CTE là đủ.
