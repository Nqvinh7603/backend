---
title: "Lưu cây danh mục trong database và lấy toàn bộ cây con thế nào?"
level: mid
access: free
order: 360
subtopic: window-cte-classics
tags: [cte, recursive, hierarchy]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [cte-vs-subquery-materialization, foreign-keys-and-relationship-tables]
quiz:
  question: "Trong `WITH RECURSIVE`, mỗi vòng phần đệ quy JOIN với gì, và khi nào dừng?"
  options:
    - "Với toàn bộ kết quả tích luỹ; dừng khi chạm giới hạn độ sâu"
    - "Với bảng gốc từ đầu mỗi vòng; dừng khi đã quét hết bảng"
    - "Với các dòng mới của vòng trước; dừng khi vòng đó không ra dòng nào"
    - "Với dòng anchor ở mọi vòng; dừng khi gặp `parent_id` là NULL"
  answer: 2
  why: "Anchor chạy một lần, phần đệ quy chỉ lặp trên các dòng mới sinh ra ở vòng trước, hết dòng mới thì dừng. Vì vậy dữ liệu có vòng lặp có thể chạy mãi, cần chống lặp và giới hạn độ sâu."
---

## Trả lời ngắn

Cách đơn giản nhất là **adjacency list**: mỗi dòng có `parent_id` trỏ tới cha, rồi dùng **recursive CTE** (`WITH RECURSIVE`) để đi xuống cả cây con. Cây **đọc nhiều, ít đổi** thì cân nhắc materialized path, closure table hoặc nested set.

```mermaid
flowchart TD
  A["Anchor: dòng gốc<br/>chạy một lần"] --> R["Phần đệ quy:<br/>JOIN con theo parent_id"]
  R -->|"còn dòng mới"| R
  R -->|"hết dòng mới"| D["Trả cả cây con"]
```

**3 ý phải nói:**

1. **`parent_id` + `WITH RECURSIVE`** là mặc định: anchor chạy một lần, phần đệ quy lặp trên **dòng mới** tới khi hết.
2. **Index `parent_id`**, chống vòng lặp, giới hạn độ sâu.
3. Đọc nhiều ít đổi: **materialized path (`ltree`)** hoặc **closure table**; cây nhỏ thì cache trong ứng dụng.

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

## Câu hỏi nối tiếp

- **Lấy breadcrumb (tổ tiên) thế nào?** Đệ quy ngược chiều: `c.id = s.parent_id`.
- **Recursive CTE còn dùng làm gì?** Sinh dãy ngày, duyệt đồ thị quan hệ.
- **Bẫy:** Gọi đệ quy từ Java, mỗi tầng một truy vấn: sinh N+1 truy vấn, trong khi một recursive CTE là đủ.
