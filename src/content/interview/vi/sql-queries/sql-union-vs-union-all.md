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

Cả hai nối kết quả của nhiều câu `SELECT` theo chiều dọc. `UNION` loại dòng trùng nên phải sort hoặc hash toàn bộ. `UNION ALL` giữ mọi dòng nên nhanh hơn.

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

## 1. `UNION` và `UNION ALL` ghép cột theo vị trí

Câu dưới đây chạy không báo lỗi, nhưng với các khách năm 2024, cột `email` lại chứa họ tên:

```sql
SELECT id, email, full_name FROM customers_2023
UNION ALL
SELECT id, full_name, email FROM customers_2024;   -- vẫn chạy, nhưng email và tên bị tráo
```

Database chỉ kiểm hai nhánh có cùng số cột và kiểu dữ liệu tương thích. Nó ghép cột thứ hai với cột thứ hai, không nhìn tên, và lấy tên cột kết quả từ câu `SELECT` đầu tiên. Vì vậy nên liệt kê rõ từng cột.

## 2. `UNION` xoá cả những dòng trùng hợp lệ

Giả sử cần cộng doanh thu từ `online_orders` và `store_orders`, mỗi nhánh chỉ lấy ngày và số tiền. Hai đơn 200.000 đồng trong cùng một ngày sẽ thành hai dòng giống hệt nhau. `UNION` so cả dòng nên chỉ giữ một, tổng doanh thu thiếu 200.000 đồng. Hai dòng nằm trong cùng một bảng cũng bị gộp như vậy.

Với đơn hàng, log hay giao dịch, mỗi dòng là một sự kiện riêng, nên dùng `UNION ALL`. `UNION` hợp với bài toán cần tập giá trị duy nhất, ví dụ danh sách `user_id` từng mua hoặc từng đánh giá, mỗi người một lần. Nếu đã biết dữ liệu không trùng, `UNION` vẫn tốn công sort hoặc hash mà kết quả không đổi.

## Câu hỏi nối tiếp

- **`ORDER BY` và `LIMIT` áp cho phần nào?** Cho toàn bộ kết quả; muốn áp riêng một nhánh thì bọc nhánh đó trong ngoặc.
- **Còn phép tập hợp nào?** `INTERSECT` lấy dòng có ở cả hai bên, `EXCEPT` lấy dòng có bên này mà không có bên kia.
- **Bẫy:** Chọn `UNION` cho chắc ăn dễ làm báo cáo thiếu tiền mà không báo lỗi. Mặc định nên viết `UNION ALL`.
