---
title: "UNION và UNION ALL khác nhau thế nào? Khi nào dùng cái nào?"
level: junior
access: pro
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
  wrong:
    - "Ngược lại: `UNION ALL` giữ mọi dòng, còn `UNION` mới là bên bỏ bớt dòng trùng."
    - "`UNION` vẫn phải sort hoặc hash toàn bộ để kiểm trùng, kể cả khi không có dòng nào trùng."
    - "`JOIN` ghép cột của hai bảng theo điều kiện khớp. Ở đây cần nối dòng của bảng này sau bảng kia."
---

## Trả lời ngắn

Cả hai **nối kết quả nhiều câu `SELECT` theo chiều dọc** (thêm dòng). **`UNION`** loại dòng trùng nên phải sắp xếp hoặc hash toàn bộ kết quả; **`UNION ALL`** chỉ nối lại nên **nhanh hơn**.

```mermaid
flowchart TD
  A["SELECT thứ nhất"] --> U["Nối dòng<br/>theo vị trí cột"]
  B["SELECT thứ hai"] --> U
  U -->|"UNION ALL"| K["Giữ mọi dòng<br/>nhanh"]
  U -->|"UNION"| D["Sort/hash loại trùng<br/>chậm hơn"]
```


**3 ý phải nói:**

1. UNION nối dòng, JOIN nối cột.
2. Cùng số cột, ghép theo vị trí.
3. Mặc định dùng `UNION ALL`.

## 1. Điều kiện để ghép được?

Giống chồng hai xấp phiếu lên nhau: các cột phải cùng thứ tự, nếu không tên nằm vào ô email.

- **Cùng số cột** ở mọi nhánh, ghép **theo vị trí**, không theo tên.
- Tên cột kết quả lấy từ câu `SELECT` đầu tiên.

```sql
SELECT id, email, full_name FROM customers_2023
UNION ALL
SELECT id, full_name, email FROM customers_2024;   -- vẫn chạy, nhưng email và tên bị tráo
```

## 2. Chọn cái nào?

| Bài toán | Dùng | Vì sao |
|---|---|---|
| Doanh thu từ `online_orders` và `store_orders` | `UNION ALL` | `UNION` có thể xoá mất hai đơn trùng mọi cột |
| Danh sách user từng mua hoặc đánh giá | `UNION` | cần mỗi `user_id` một lần |
| Gộp log nhiều bảng | `UNION ALL` | mỗi dòng là một sự kiện |

`UNION` so **cả dòng**, và loại trùng cả trong cùng một bảng.

## Câu hỏi nối tiếp

- **`ORDER BY` và `LIMIT` áp cho phần nào?** Cho toàn bộ kết quả; muốn áp riêng một nhánh thì bọc nhánh đó trong ngoặc.
- **Còn phép tập hợp nào?** `INTERSECT` (có ở cả hai) và `EXCEPT` (có bên này, không có bên kia).
- **Bẫy:** "`UNION` an toàn hơn vì không lặp dữ liệu." Nó có thể âm thầm xoá dòng hợp lệ, và chậm hơn.
