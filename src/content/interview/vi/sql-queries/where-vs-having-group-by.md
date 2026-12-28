---
title: "WHERE và HAVING khác nhau thế nào?"
level: junior
access: pro
order: 140
subtopic: sql-basics
tags: [group-by, aggregation, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [sql-logical-query-processing-order, count-star-vs-count-column, window-function-vs-group-by]
quiz:
  question: "Lấy các khách có hơn 5 đơn từ bảng `orders`. Câu nào đúng?"
  options:
    - "`... WHERE COUNT(*) > 5 GROUP BY customer_id`"
    - "`... GROUP BY customer_id HAVING COUNT(*) > 5`"
    - "`... GROUP BY customer_id WHERE COUNT(*) > 5`"
    - "`... WHERE customer_id > 5 GROUP BY customer_id`"
  answer: 1
  why: "`WHERE` lọc từng dòng trước khi gom nhóm nên không dùng được hàm gộp; điều kiện trên `COUNT` phải đặt ở `HAVING`, sau `GROUP BY`."
  wrong:
    - "`WHERE` lọc từng dòng trước khi gom nhóm, lúc đó chưa có `COUNT`, nên database báo lỗi."
    - "Sai cú pháp: `WHERE` phải đứng trước `GROUP BY`, và dù đặt ở đâu nó cũng không nhận hàm gộp."
    - "Câu này chạy được nhưng lọc theo giá trị `customer_id` lớn hơn 5, không liên quan tới số đơn."
---

## Trả lời ngắn

`WHERE` lọc từng dòng trước khi gom nhóm nên không dùng được hàm gộp. `HAVING` lọc từng nhóm sau `GROUP BY`, nên điều kiện trên `COUNT`, `SUM`, `AVG` đặt ở đây.

```mermaid
flowchart TD
  T["Bảng"] --> W["WHERE: lọc dòng<br/>không có aggregate"]
  W --> G["GROUP BY: gom nhóm"]
  G --> H["HAVING: lọc nhóm<br/>COUNT, SUM, AVG"]
  H --> S["SELECT"]
```

**3 ý phải nói:**

1. `WHERE` lọc dòng trước khi gom.
2. `HAVING` lọc nhóm sau khi gom.
3. Cột ngoài hàm gộp phải có trong `GROUP BY`.

## 1. `WHERE` lọc đơn hàng, `HAVING` lọc khách hàng

Phòng kinh doanh cần danh sách khách đã đặt hơn 5 đơn kể từ đầu năm 2026. Ngày đặt là thông tin của từng đơn, còn "hơn 5 đơn" chỉ biết được sau khi đếm.

```sql
SELECT customer_id, COUNT(*) AS orders
FROM orders
WHERE created_at >= '2026-01-01'   -- điều kiện trên dòng
GROUP BY customer_id
HAVING COUNT(*) > 5;               -- điều kiện trên nhóm
```

Nếu viết `WHERE COUNT(*) > 5`, database báo lỗi ngay, vì lúc `WHERE` chạy chưa có nhóm nào để đếm.

## 2. Điều kiện trên dòng nên đặt ở `WHERE` để dùng được index

Muốn bỏ một khách ra khỏi báo cáo thì `HAVING customer_id <> 7` vẫn cho kết quả đúng. Tuy vậy, theo thứ tự xử lý, đơn của khách 7 được gom và đếm rồi mới bị bỏ. Đặt ở `WHERE` thì các dòng đó bị loại từ đầu, và điều kiện như khoảng ngày có thể dùng index. Chỉ đưa vào `HAVING` những điều kiện cần hàm gộp.

## 3. Cột ngoài hàm gộp phải có trong `GROUP BY`

Thêm `status` vào `SELECT` của câu trên sẽ bị báo lỗi: một khách có nhiều đơn với nhiều trạng thái, database không biết lấy giá trị nào. PostgreSQL và MySQL đều chặn theo mặc định. MySQL tắt `ONLY_FULL_GROUP_BY` thì trả về một giá trị bất kỳ trong nhóm, rất khó phát hiện vì câu lệnh vẫn chạy.

## Câu hỏi nối tiếp

- **Có `HAVING` mà không có `GROUP BY` được không?** Được, khi đó cả bảng là một nhóm.
- **Dùng alias trong `HAVING` được không?** MySQL cho, PostgreSQL thì không. Viết lại `COUNT(*)` thì chạy ở cả hai.
- **Bẫy:** Chuyển điều kiện ngày từ `WHERE` sang `HAVING created_at >= …` sẽ báo lỗi, vì sau khi gom mỗi khách không còn một `created_at` duy nhất.
