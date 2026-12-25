---
title: "Lưu cây danh mục trong database và lấy toàn bộ cây con thế nào?"
level: mid
access: pro
order: 360
subtopic: window-cte-classics
tier: extended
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
  wrong:
    - "Phần đệ quy chỉ thấy các dòng mới của vòng trước. Giới hạn độ sâu là lưới an toàn tự thêm, không phải điều kiện dừng."
    - "Đầu vào mỗi vòng là dòng mới của vòng trước. Quét hết bảng cũng không dừng: dữ liệu có vòng lặp vẫn chạy mãi."
    - "Anchor chỉ chạy một lần. Từ vòng hai, đầu vào là dòng của vòng trước, và `parent_id` NULL không phải tín hiệu dừng."
---

## Trả lời ngắn

Cách đơn giản nhất: mỗi dòng có **`parent_id`** trỏ tới cha, rồi dùng **`WITH RECURSIVE`** để đi xuống cả cây con. Cây **đọc nhiều, ít đổi** thì cân nhắc lưu đường dẫn hoặc closure table.

```mermaid
flowchart TD
  A["Anchor: dòng gốc<br/>chạy một lần"] --> R["Phần đệ quy:<br/>JOIN con theo parent_id"]
  R -->|"còn dòng mới"| R
  R -->|"hết dòng mới"| D["Trả cả cây con"]
```


**3 ý phải nói:**

1. `parent_id` + `WITH RECURSIVE` là mặc định.
2. Index `parent_id`, chống vòng lặp.
3. Cây nhỏ thì cache trong ứng dụng.

## 1. Viết recursive CTE thế nào?

Giống tìm cả họ hàng: bắt đầu từ ông, tìm các con, rồi tìm con của các con, tới khi không còn ai mới.

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id, name, 1 AS depth, ARRAY[id] AS path
  FROM category WHERE id = 10                          -- anchor: điểm xuất phát
  UNION ALL
  SELECT c.id, c.parent_id, c.name, s.depth + 1, s.path || c.id
  FROM category c JOIN sub s ON c.parent_id = s.id     -- bước đệ quy
  WHERE NOT c.id = ANY(s.path) AND s.depth < 20        -- chống vòng lặp
)
SELECT * FROM sub ORDER BY path;
```

## 2. Nó chạy ra sao?

- Phần **anchor** chạy một lần.
- **Phần đệ quy** lặp, mỗi vòng chỉ JOIN với **các dòng mới sinh ở vòng trước**; không còn dòng mới thì dừng.
- Dữ liệu có vòng lặp sẽ chạy mãi, nên cần chống lặp và giới hạn độ sâu.
- Cần **index `parent_id`**, nếu không mỗi vòng quét cả bảng.

## 3. Các mô hình cây khác?

| Mô hình | Đọc cây con | Di chuyển nhánh |
|---|---|---|
| `parent_id` | recursive CTE | sửa 1 dòng |
| Lưu đường dẫn (`ltree`, `'1/5/%'`) | rất nhanh | sửa cả nhánh |
| Closure table | join một bảng | xoá/chèn nhiều dòng |

## Câu hỏi nối tiếp

- **Lấy breadcrumb (tổ tiên)?** Đệ quy ngược chiều: `c.id = s.parent_id`.
- **Danh mục vài nghìn node?** Nạp cả cây vào bộ nhớ ứng dụng và cache.
- **Bẫy:** Gọi từ Java mỗi tầng một truy vấn: thành N+1 truy vấn, trong khi một recursive CTE là đủ.
