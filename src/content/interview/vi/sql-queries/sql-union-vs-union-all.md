---
title: "UNION và UNION ALL khác nhau thế nào? Khi nào dùng cái nào?"
level: junior
access: free
order: 150
subtopic: sql-basics
tags: [union, set-operations, sql]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by]
related: [sql-join-types-inner-left-self, sql-find-delete-duplicate-rows, sql-logical-query-processing-order]
quiz:
  question: "Gộp log từ hai bảng theo tháng, biết chắc không có dòng nào trùng nhau. Nên dùng gì?"
  options:
    - "`UNION ALL`, vì chỉ nối dòng, không tốn sort/hash loại trùng"
    - "`UNION`, vì `UNION ALL` không bảo đảm giữ hết dòng"
    - "`UNION`, vì nó nhanh hơn khi không có dòng trùng"
    - "`JOIN` hai bảng theo cột thời gian"
  answer: 0
  why: "`UNION` luôn sort hoặc hash toàn bộ kết quả để loại trùng, kể cả khi thực tế không có dòng trùng. `UNION ALL` giữ mọi dòng và chỉ nối lại; `JOIN` ghép cột chứ không nối dòng."
---

## Trả lời ngắn

Cả hai **nối kết quả nhiều câu `SELECT` theo chiều dọc** (thêm dòng). **`UNION`** loại dòng trùng nên phải sort hoặc hash toàn bộ kết quả; **`UNION ALL`** giữ mọi dòng, chỉ nối lại, nên **nhanh hơn**.

```mermaid
flowchart TD
  A["SELECT thứ nhất"] --> U["Nối dòng<br/>theo vị trí cột"]
  B["SELECT thứ hai"] --> U
  U -->|"UNION ALL"| K["Giữ mọi dòng<br/>nhanh"]
  U -->|"UNION"| D["Sort/hash loại trùng<br/>chậm hơn"]
```

**3 ý phải nói:**

1. `UNION`/`UNION ALL` **nối dòng**; `JOIN` nối **cột**.
2. Cần **cùng số cột**, ghép **theo vị trí**, tên cột lấy theo câu đầu.
3. **`UNION`** loại trùng theo cả dòng, tốn sort/hash; mặc định **`UNION ALL`**, chỉ `UNION` khi cần danh sách không trùng.

## 1. Điều kiện để ghép được là gì?

- **Cùng số cột** ở mọi nhánh.
- **Kiểu tương thích theo vị trí**: cột 1 ghép với cột 1, không ghép theo tên.
- **Tên cột** của kết quả lấy từ câu `SELECT` đầu tiên.

```sql
SELECT id, email, full_name FROM customers_2023
UNION ALL
SELECT id, full_name, email FROM customers_2024;   -- vẫn chạy, nhưng email và tên bị tráo cột
```

## 2. Kết quả khác nhau thế nào?

`binh@x.com` có ở cả hai bảng:

| Câu | Số dòng `binh@x.com` |
|---|---|
| `SELECT email FROM a UNION SELECT email FROM b` | 1 |
| `SELECT email FROM a UNION ALL SELECT email FROM b` | 2 |

`UNION` so **cả dòng**, không theo một cột; và nó loại trùng **cả trong cùng một bảng**, không chỉ giữa hai bảng.

## 3. Ví dụ thực tế chọn cái nào?

| Bài toán | Dùng | Vì sao |
|---|---|---|
| Báo cáo doanh thu từ `online_orders` và `store_orders` | `UNION ALL` | Hai nguồn khác nhau; `UNION` có thể **xoá mất** hai đơn trùng mọi cột |
| Danh sách user từng mua, đánh giá hoặc thêm wishlist | `UNION` | Cần mỗi `user_id` một lần |
| Gộp log từ nhiều bảng | `UNION ALL` | Mỗi dòng log là một sự kiện |

```sql
SELECT id, total, created_at, 'ONLINE' AS source FROM online_orders
UNION ALL
SELECT id, total, created_at, 'STORE'  AS source FROM store_orders;
```

Cột hằng `source` vừa cho biết nguồn, vừa giữ hai đơn cùng `id` ở hai bảng không bị coi là trùng.

## Câu hỏi nối tiếp

- **`ORDER BY` và `LIMIT` áp cho phần nào?** Cho **toàn bộ** kết quả; muốn áp riêng một nhánh thì bọc nhánh đó trong ngoặc.
- **Loại trùng theo một cột thôi?** `UNION` không làm được; dùng `GROUP BY`, `DISTINCT ON` (PostgreSQL) hoặc `ROW_NUMBER()`.
- **Còn phép tập hợp nào khác?** `INTERSECT` (có ở cả hai) và `EXCEPT` (có ở bên này, không có ở bên kia); MySQL hỗ trợ từ 8.0.31.
- **Bẫy:** "`UNION` an toàn hơn vì không lặp dữ liệu." Nó có thể âm thầm xoá những dòng hợp lệ trùng nhau, và chậm hơn.
