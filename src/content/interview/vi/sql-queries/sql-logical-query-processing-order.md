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

Thứ tự logic: `FROM` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`. Alias sinh ra ở bước `SELECT`, nên `WHERE` chưa thấy, còn `ORDER BY` dùng được.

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

## 1. `SELECT` viết đầu câu nhưng xử lý ở bước 5

Đọc câu dưới đây theo số ở cuối dòng, đừng đọc từ trên xuống:

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  lọc dòng
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  lọc nhóm
ORDER BY total DESC                           -- 6  alias dùng được
LIMIT 10;                                     -- 7
```

`WHERE` bỏ đơn chưa thanh toán khi dữ liệu còn là từng dòng. Phần còn lại được gom theo khách, `HAVING` bỏ những khách mua từ 1.000 trở xuống. Tới bước 5 mới có cột tên `total`, vừa kịp cho `ORDER BY`.

## 2. `WHERE` báo lỗi khi dùng alias hoặc window function

`WHERE total > 1000` lỗi vì ở bước 2 chưa có `total`. Cách sửa tuỳ alias đó là gì. Biểu thức trên từng dòng như `price * qty` thì viết lại nguyên biểu thức trong `WHERE`. Hàm gộp như `SUM(amount)` thì đưa xuống `HAVING`.

`ROW_NUMBER()` cũng được tính ở bước `SELECT`, nên không lọc được trong `WHERE` cùng cấp. Muốn lấy top 3 mỗi nhóm thì bọc câu đó thành subquery rồi lọc `rn <= 3` ở câu ngoài.

## 3. Optimizer được đổi thứ tự nếu kết quả giữ nguyên

Bảy bước trên quy định câu SQL có nghĩa gì. Khi chạy thật, database có thể đọc `orders` bằng index theo `status`, hoặc lấy sẵn thứ tự từ index để khỏi sort. Muốn biết nó làm gì thì xem `EXPLAIN`.

## Câu hỏi nối tiếp

- **Điều kiện nên đặt ở `WHERE` hay `HAVING`?** Không dùng hàm gộp thì đặt ở `WHERE`, để bớt dòng trước khi gom nhóm.
- **Phân trang bằng `LIMIT` cần gì?** `ORDER BY` phải kết thúc bằng cột duy nhất như `id`, nếu không các dòng bằng nhau có thể nhảy trang.
- **Bẫy:** Thấy `GROUP BY total` chạy trên PostgreSQL hay MySQL rồi tưởng `WHERE` cũng nhận alias. Đó là phần mở rộng riêng cho `GROUP BY`.
