---
title: "Lưu cây danh mục trong database và lấy toàn bộ cây con thế nào?"
level: mid
access: free
order: 360
subtopic: window-cte-classics
tags: [cte, recursive, hierarchy]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [cte-vs-subquery-materialization, foreign-keys-and-relationship-tables]
---

## Trả lời ngắn

Cách đơn giản nhất là **adjacency list**: mỗi dòng có `parent_id` trỏ tới cha, rồi dùng **recursive CTE** (`WITH RECURSIVE`) để đi xuống cả cây con. Cây **đọc nhiều, ít đổi** thì cân nhắc materialized path (`ltree`), closure table hoặc nested set: đọc nhanh hơn, ghi phức tạp hơn.

## 1. Viết recursive CTE thế nào?

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id, name, 1 AS depth, ARRAY[id] AS path
  FROM category WHERE id = 10                          -- anchor (điểm xuất phát)
  UNION ALL
  SELECT c.id, c.parent_id, c.name, s.depth + 1, s.path || c.id
  FROM category c JOIN sub s ON c.parent_id = s.id     -- bước đệ quy
  WHERE NOT c.id = ANY(s.path) AND s.depth < 20        -- chống vòng lặp
)
SELECT * FROM sub ORDER BY path;
```

## 2. Nó chạy ra sao?

- Chạy phần **anchor** một lần.
- Lặp **phần đệ quy** trên các dòng **mới sinh ở vòng trước**, tới khi không còn dòng mới.
- Cần **index trên `parent_id`**, nếu không mỗi vòng là một lần quét bảng.
- PostgreSQL 14+ có cú pháp `CYCLE ... SET is_cycle` và `SEARCH DEPTH FIRST BY`.

## 3. Các mô hình cây khác?

| Mô hình | Đọc cây con | Di chuyển nhánh | Ghi chú |
|---|---|---|---|
| Adjacency list | Recursive CTE | Sửa 1 dòng | Mặc định nên dùng |
| Materialized path | `path LIKE '1/5/%'` hoặc `ltree` | Sửa cả nhánh | Đọc rất nhanh |
| Closure table | Join một bảng | Xoá/chèn nhiều dòng | Hỏi tổ tiên/con cháu linh hoạt |
| Nested set | Range `lft..rgt` | Đánh số lại nửa cây | Hầu như không còn đáng dùng |

## 4. Cây nhỏ thì sao?

Danh mục vài nghìn node: **load cả cây vào bộ nhớ ứng dụng** và cache. Đơn giản hơn mọi mô hình trên.

## Tóm tắt

- `parent_id` + `WITH RECURSIVE` là mặc định.
- Anchor chạy một lần, phần đệ quy lặp trên dòng mới.
- Index `parent_id`, chống vòng lặp, giới hạn độ sâu.
- Đọc nhiều ít đổi: materialized path hoặc closure table.
- Cây nhỏ: cache trong ứng dụng.

## Câu hỏi nối tiếp

- **Lấy breadcrumb (tổ tiên) thế nào?** Đệ quy ngược chiều: `c.id = s.parent_id`.
- **Recursive CTE còn dùng làm gì?** Sinh dãy ngày, duyệt đồ thị quan hệ.
- **Bẫy:** Gọi đệ quy từ Java, mỗi tầng một truy vấn: sinh N+1 truy vấn, trong khi một recursive CTE là đủ.
