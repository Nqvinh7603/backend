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
---

## Trả lời ngắn

Thứ tự **logic**: `FROM`/`JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT`. Alias sinh ra ở bước `SELECT`, nên `WHERE` **chưa thấy alias**, còn `ORDER BY` **dùng được**.

```mermaid
flowchart TD
  F["FROM / JOIN"] --> W["WHERE: lọc dòng"]
  W --> G["GROUP BY → HAVING"]
  G --> S["SELECT: sinh alias"]
  S --> O["DISTINCT → ORDER BY"]
  O --> L["LIMIT / OFFSET"]
```

**3 ý phải nói:**

1. **FROM → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT**.
2. **`WHERE` không thấy alias và window function**; `ORDER BY` thấy. Lọc dòng ở `WHERE`, lọc nhóm ở `HAVING`.
3. Đây là thứ tự **logic**; kế hoạch **vật lý** của optimizer có thể khác.

## 1. Đánh số một câu cụ thể?

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  lọc dòng
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  lọc nhóm
ORDER BY total DESC                           -- 6  alias dùng được
LIMIT 10;                                     -- 7
```

## 2. Thứ tự này dẫn tới những lỗi nào?

- **`WHERE total > 1000` lỗi**: lặp lại biểu thức, dùng `HAVING`, hoặc bọc subquery/CTE rồi lọc ngoài.
- **Window function trong `WHERE` lỗi**: `ROW_NUMBER() OVER ...` tính ở bước `SELECT`; muốn "top N mỗi nhóm" phải bọc subquery.
- **Phân trang không ổn định**: `LIMIT` áp cuối cùng, nên `ORDER BY` thiếu cột phân định duy nhất sẽ cho trang lặp hoặc sót.

PostgreSQL cho dùng alias trong `GROUP BY` (và `ORDER BY`) nhưng không trong `HAVING`; MySQL cho cả trong `HAVING`. Alias trong `GROUP BY`/`HAVING` là **mở rộng**, không phải chuẩn.

## 3. Database có chạy đúng thứ tự đó không?

**Không nhất thiết.** Đây là thứ tự **logic**, quy định ý nghĩa. Optimizer được tự do chạy **vật lý** khác (đẩy điều kiện xuống sớm, dùng index để bỏ sort, đổi thứ tự join) miễn kết quả không đổi. Muốn biết thực tế, xem `EXPLAIN`.

## Câu hỏi nối tiếp

- **Điều kiện nên đặt `WHERE` hay `HAVING`?** Không phụ thuộc aggregate thì đặt `WHERE` để lọc sớm.
- **Phân trang cần gì?** `ORDER BY` có cột phân định duy nhất (thêm `id`).
- **Bẫy:** "Database chạy theo đúng thứ tự chữ viết trong câu SQL." Optimizer thường sắp lại hoàn toàn.
