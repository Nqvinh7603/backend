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

`WHERE` lọc **từng dòng trước** khi gom nhóm, nên **không dùng được hàm gộp**. `HAVING` lọc **từng nhóm sau** `GROUP BY`, nên điều kiện trên `COUNT`, `SUM`, `AVG` đặt ở đây.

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
3. Cột `SELECT` phải nằm trong `GROUP BY`.

## 1. Ví dụ dùng cả hai?

Giống chấm thi đua lớp: loại bài nộp muộn trước (`WHERE`), rồi chỉ khen những lớp có hơn 10 bài đạt (`HAVING`).

```sql
SELECT customer_id, COUNT(*) AS orders
FROM orders
WHERE created_at >= '2026-01-01'   -- điều kiện trên dòng
GROUP BY customer_id
HAVING COUNT(*) > 5;               -- điều kiện trên nhóm
```

## 2. Sao không dồn hết vào `HAVING`?

- `WHERE` dùng được index và loại dòng **trước** khi gom; `HAVING` gom mọi thứ rồi mới vứt bớt.
- `WHERE COUNT(*) > 5` báo lỗi, vì lúc `WHERE` chạy chưa có nhóm nào.

## 3. Quy tắc `GROUP BY` là gì?

Mọi cột trong `SELECT` phải **nằm trong `GROUP BY` hoặc trong hàm gộp**. PostgreSQL và MySQL mặc định báo lỗi; MySQL tắt `ONLY_FULL_GROUP_BY` thì trả một giá trị ngẫu nhiên của nhóm, bug khó thấy.

## Câu hỏi nối tiếp

- **Có `HAVING` mà không có `GROUP BY` được không?** Được, cả bảng là một nhóm.
- **Dùng alias trong `HAVING` được không?** PostgreSQL không (vì `HAVING` chạy trước `SELECT`), MySQL có; viết lại biểu thức là chạy mọi nơi.
- **Bẫy:** "`HAVING` chỉ là `WHERE` viết sau `GROUP BY`." Chúng chạy ở hai bước khác nhau, trên dòng và trên nhóm.
