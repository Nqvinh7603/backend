---
title: "Thứ tự thực thi logic của câu SELECT là gì? Vì sao không dùng alias của SELECT trong WHERE được?"
level: junior
access: free
order: 130
subtopic: sql-basics
tags: [sql-basics, query-execution]
posts: [database-erd-join-group-by, sql-chay-the-nao-va-execution-plan]
related: [where-vs-having-group-by, window-function-vs-group-by, explain-vs-explain-analyze]
quiz:
  question: "Vì sao `SELECT price * qty AS total FROM items WHERE total > 100` báo lỗi, còn `ORDER BY total` thì chạy được?"
  options:
    - "Alias chỉ dùng được cho cột gốc, không dùng cho biểu thức"
    - "`WHERE` chạy sau `ORDER BY`, lúc đó alias đã bị xoá"
    - "Alias chỉ có hiệu lực trong `GROUP BY` và `HAVING`"
    - "`WHERE` chạy trước `SELECT`, nên lúc đó alias chưa tồn tại"
  answer: 3
  why: "Thứ tự logic là FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY; alias sinh ra ở bước SELECT nên `WHERE` chưa thấy, còn `ORDER BY` chạy sau nên thấy."
  wrong:
    - "Alias đặt cho biểu thức vẫn dùng được, bằng chứng là `ORDER BY total` trong chính câu này chạy tốt."
    - "Ngược lại: `WHERE` chạy gần đầu, còn `ORDER BY` chạy cuối cùng, sau `SELECT`."
    - "Theo thứ tự logic, `GROUP BY` và `HAVING` cũng chạy trước `SELECT`. Nơi chắc chắn thấy alias là `ORDER BY`."
---

## Trả lời ngắn

Thứ tự **logic**: `FROM` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`. Alias sinh ra ở bước `SELECT`, nên `WHERE` **chưa thấy alias**, còn `ORDER BY` **dùng được**.

```mermaid
flowchart TD
  F["FROM / JOIN"] --> W["WHERE: lọc dòng"]
  W --> G["GROUP BY → HAVING"]
  G --> S["SELECT: sinh alias"]
  S --> O["DISTINCT → ORDER BY"]
  O --> L["LIMIT / OFFSET"]
```


**3 ý phải nói:**

1. FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY.
2. `WHERE` không thấy alias.
3. Optimizer có thể chạy khác thứ tự.

## 1. Đánh số một câu cụ thể?

Giống nấu ăn: lấy nguyên liệu, nhặt bỏ cái hỏng, chia phần, bỏ phần không đạt, rồi mới bày đĩa và đặt tên món.

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  lọc dòng
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  lọc nhóm
ORDER BY total DESC                           -- 6  alias dùng được
LIMIT 10;                                     -- 7
```

## 2. Thứ tự này gây lỗi gì?

- **`WHERE total > 1000` lỗi**: lặp lại biểu thức, dùng `HAVING`, hoặc bọc subquery rồi lọc ngoài.
- **Window function trong `WHERE` lỗi**: `ROW_NUMBER()` tính ở bước `SELECT`; muốn "top N mỗi nhóm" phải bọc subquery.

## 3. Database có chạy đúng thứ tự đó không?

**Không nhất thiết.** Thứ tự logic quy định **ý nghĩa**; optimizer được chạy khác (lọc sớm hơn, dùng index để khỏi sắp xếp) miễn kết quả không đổi. Xem `EXPLAIN` để biết thực tế.

## Câu hỏi nối tiếp

- **Điều kiện đặt `WHERE` hay `HAVING`?** Không dùng hàm gộp thì đặt `WHERE` để lọc sớm.
- **Phân trang cần gì?** `ORDER BY` có cột duy nhất (thêm `id`), vì `LIMIT` áp cuối cùng.
- **Bẫy:** "Database chạy đúng thứ tự chữ viết trong câu SQL." Câu viết bắt đầu bằng `SELECT`, nhưng `SELECT` chạy gần cuối.
