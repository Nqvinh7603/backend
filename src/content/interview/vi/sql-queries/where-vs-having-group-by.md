---
title: "WHERE và HAVING khác nhau thế nào?"
level: junior
access: free
order: 110
tags: [group-by, aggregation, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [sql-logical-query-processing-order, count-star-vs-count-column, window-function-vs-group-by]
---

## Trả lời ngắn

`WHERE` lọc từng dòng *trước* khi gom nhóm, nên không dùng được hàm tổng hợp. `HAVING` lọc từng nhóm *sau* `GROUP BY`, nên điều kiện trên `COUNT`, `SUM`, `AVG` phải đặt ở đây. Điều kiện không phụ thuộc aggregate nên luôn đặt ở `WHERE` để giảm dữ liệu sớm.

## Giải thích sâu

Ví dụ: "thể loại sách nào được đặt mượn hơn 10 lần trong năm 2024, chỉ tính sách tiếng Việt":

```sql
SELECT b.genre, COUNT(*) AS reservations
FROM reservation r
JOIN book b ON b.id = r.book_id
WHERE b.language = 'vi'                       -- điều kiện trên dòng
  AND r.created_at >= '2024-01-01'
  AND r.created_at <  '2025-01-01'
GROUP BY b.genre
HAVING COUNT(*) > 10;                         -- điều kiện trên nhóm
```

Vì sao không dồn hết vào `HAVING`? Về ngữ nghĩa, `HAVING b.language = 'vi'` thậm chí không hợp lệ nếu `language` không nằm trong `GROUP BY`. Về hiệu năng, `WHERE` cho phép dùng index và loại dòng trước khi gom nhóm; lọc ở `HAVING` nghĩa là gom nhóm mọi thứ rồi mới vứt bớt. (PostgreSQL có thể tự đẩy điều kiện trên cột group xuống, nhưng đừng trông chờ vào điều đó.)

Quy tắc `GROUP BY`: mọi cột trong `SELECT` phải nằm trong `GROUP BY` hoặc nằm trong aggregate. MySQL cũ (tắt `ONLY_FULL_GROUP_BY`) cho phép vi phạm và trả về giá trị ngẫu nhiên của nhóm — nguồn bug khó thấy. PostgreSQL cho phép chọn cột phụ thuộc hàm vào PK đã group.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Có `HAVING` mà không có `GROUP BY` được không?" → được, cả bảng là một nhóm.
- Nhắc `ONLY_FULL_GROUP_BY` cho thấy kinh nghiệm MySQL thực tế.
- Lọc theo khoảng thời gian bằng `>=` và `<` thay vì hàm trên cột để dùng được index.
- **Hiểu lầm thường gặp:** `HAVING` chỉ là `WHERE` viết sau `GROUP BY` — chúng chạy ở hai giai đoạn khác nhau trên hai đối tượng khác nhau.
