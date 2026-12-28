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

Mỗi dòng giữ `parent_id` trỏ tới cha, rồi `WITH RECURSIVE` đi từ một nút xuống hết cây con. Cây đọc nhiều, ít đổi thì cân nhắc lưu đường dẫn hoặc closure table.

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

## 1. Câu `WITH RECURSIVE` lấy cây con của danh mục 10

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

Cột `path` ghi các id đã đi qua, để chống lặp và để sắp con nằm sau cha.

## 2. Mỗi vòng chỉ JOIN với dòng mới của vòng trước

Danh mục 10 có hai con 21 và 22, còn 21 có con 35. Anchor chạy một lần và cho ra 10. Vòng đầu tìm con của 10, được 21 và 22. Vòng sau chỉ tìm con của 21 và 22, được 35. Vòng tiếp không ra dòng nào nên truy vấn dừng.

Nếu 10 bị sửa nhầm thành con của 35 thì vòng nào cũng có dòng mới và câu lệnh chạy mãi. Điều kiện trên `path` chặn việc này, `depth < 20` là lớp chặn thứ hai.

Cột `parent_id` cần index, nếu không mỗi vòng dễ phải quét cả bảng.

## 3. Khi nào đổi sang `ltree` hoặc closure table

Với `parent_id`, chuyển nhánh chỉ sửa một dòng, nên hãy chọn nó trước. Cây đọc nhiều, ít đổi thì có thể lưu sẵn đường dẫn (`ltree`, hoặc chuỗi tìm bằng `'1/5/%'`). Đọc rất nhanh, nhưng chuyển nhánh phải sửa mọi dòng trong nhánh.

Closure table lưu mọi cặp tổ tiên, con cháu ở bảng riêng. Đọc cây con chỉ cần một phép join, còn chuyển nhánh phải xoá và chèn nhiều dòng.

## Câu hỏi nối tiếp

- **Lấy breadcrumb (các tổ tiên) thế nào?** Đệ quy ngược chiều: `c.id = s.parent_id`.
- **Danh mục chỉ vài nghìn nút?** Nạp cả cây vào bộ nhớ ứng dụng và cache.
- **Bẫy:** Viết vòng lặp Java hỏi con của từng nút thì mỗi nút tốn một truy vấn, trong khi một recursive CTE là đủ.
