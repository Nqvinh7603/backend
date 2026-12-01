---
title: "WHERE và HAVING khác nhau thế nào?"
level: junior
access: free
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

1. **`WHERE` lọc dòng trước khi gom**, không dùng được aggregate.
2. **`HAVING` lọc nhóm sau `GROUP BY`**; điều kiện thường đặt ở `WHERE` để **dùng index và lọc sớm**.
3. Cột trong `SELECT` phải **nằm trong `GROUP BY` hoặc được gộp**.

## 1. Ví dụ dùng cả hai?

"Thể loại sách nào được đặt mượn hơn 10 lần trong năm 2024, chỉ tính sách tiếng Việt":

```sql
SELECT b.genre, COUNT(*) AS reservations
FROM reservation r JOIN book b ON b.id = r.book_id
WHERE b.language = 'vi'                    -- điều kiện trên dòng
  AND r.created_at >= '2024-01-01'
  AND r.created_at <  '2025-01-01'
GROUP BY b.genre
HAVING COUNT(*) > 10;                      -- điều kiện trên nhóm
```

## 2. Sao không dồn hết vào `HAVING`?

- **Ý nghĩa**: `HAVING b.language = 'vi'` không hợp lệ nếu `language` không nằm trong `GROUP BY`.
- **Hiệu năng**: `WHERE` dùng được index và loại dòng **trước** khi gom; `HAVING` gom mọi thứ rồi mới vứt bớt.
- PostgreSQL có thể tự đẩy điều kiện trên cột nhóm xuống, nhưng đừng trông vào đó.

## 3. Quy tắc `GROUP BY` là gì?

Mọi cột trong `SELECT` phải **nằm trong `GROUP BY` hoặc trong aggregate**.

| Database | Vi phạm thì |
|---|---|
| MySQL tắt `ONLY_FULL_GROUP_BY` | Cho chạy, trả giá trị ngẫu nhiên của nhóm (bug khó thấy) |
| MySQL 5.7+ mặc định, PostgreSQL | Báo lỗi |
| PostgreSQL | Cho chọn cột phụ thuộc hàm vào PK đã group |

## 4. Viết sai thì lỗi thế nào?

```sql
SELECT user_id, SUM(total) FROM orders
WHERE SUM(total) > 1000            -- LỖI: aggregate không được nằm trong WHERE
GROUP BY user_id;

SELECT user_id, SUM(total) AS spent FROM orders
GROUP BY user_id HAVING SUM(total) > 1000;   -- đúng; HAVING spent > 1000 chỉ chạy trên MySQL
```

PostgreSQL không cho dùng alias của `SELECT` trong `HAVING` (vì `HAVING` chạy trước `SELECT`); MySQL cho phép như một mở rộng. Viết lại biểu thức thì chạy được ở mọi nơi.

## Câu hỏi nối tiếp

- **Có `HAVING` mà không có `GROUP BY` được không?** Được, cả bảng là một nhóm.
- **Lọc theo khoảng thời gian sao cho dùng index?** Dùng `>=` và `<` trên chính cột, không bọc hàm.
- **Bẫy:** "`HAVING` chỉ là `WHERE` viết sau `GROUP BY`." Chúng chạy ở hai giai đoạn khác nhau, trên hai đối tượng khác nhau.
