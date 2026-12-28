---
title: "Lấy 3 đơn mới nhất của mỗi khách hàng (top-N mỗi nhóm) thế nào?"
level: mid
access: pro
order: 340
subtopic: window-cte-classics
tags: [sql-interview, window-function, lateral]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [window-function-vs-group-by, sql-second-highest-salary, composite-index-leftmost-prefix]
quiz:
  question: "Lấy 3 đơn mới nhất mỗi khách bằng `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) AS rn`. Lọc `rn <= 3` ở đâu?"
  options:
    - "Ngay trong `WHERE` của cùng câu SELECT"
    - "Trong `HAVING`, vì `ROW_NUMBER` là hàm gộp"
    - "Bằng `GROUP BY customer_id` kèm `LIMIT 3`"
    - "Ở truy vấn ngoài, bọc quanh câu có `ROW_NUMBER`"
  answer: 3
  why: "Window function tính ở bước SELECT, sau `WHERE` và `HAVING`, nên phải bọc thành subquery hay CTE rồi lọc `rn <= 3` bên ngoài. `ROW_NUMBER` không phải hàm gộp, và `LIMIT` áp cho cả kết quả chứ không theo nhóm."
  wrong:
    - "`WHERE` chạy trước khi window function được tính, nên lúc đó `rn` chưa tồn tại và câu lệnh báo lỗi."
    - "`ROW_NUMBER` là window function, không phải hàm gộp. `HAVING` cũng chạy trước khi nó được tính."
    - "`GROUP BY` gộp mỗi khách còn một dòng, còn `LIMIT 3` cắt cả kết quả còn 3 dòng chứ không cắt theo từng khách."
---

## Trả lời ngắn

Dùng `ROW_NUMBER()` đánh số đơn trong từng khách, mới nhất là 1, rồi lọc `rn <= 3` ở truy vấn bọc ngoài. Khi ít khách mà mỗi khách rất nhiều đơn thì dùng `LATERAL` kèm index.

```mermaid
flowchart TD
  Q["Top 3 đơn<br/>mỗi khách"] -->|"hầu hết khách, ít đơn"| W["ROW_NUMBER<br/>PARTITION BY khách"]
  W --> F["Lọc rn ≤ 3<br/>ở truy vấn ngoài"]
  Q -->|"ít khách, nhiều đơn"| L["LATERAL + index<br/>khách, ngày giảm dần"]
  L --> R["Đọc 3 entry<br/>mỗi khách rồi dừng"]
```

**3 ý phải nói:**

1. `ROW_NUMBER`, lọc ở truy vấn ngoài.
2. Nhiều dòng mỗi nhóm: `LATERAL` + index.
3. Thêm `id` vào `ORDER BY`.

## 1. `ROW_NUMBER` đánh số trong từng khách, lọc ở truy vấn ngoài

Viết `WHERE rn <= 3` cùng cấp với `ROW_NUMBER()` thì PostgreSQL báo cột `rn` không tồn tại. `WHERE` chạy trước bước tính window function, nên lúc lọc chưa có số thứ tự nào. Vì vậy phải bọc câu đánh số thành subquery hoặc CTE:

```sql
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;
```

`PARTITION BY` làm số đếm quay về 1 ở mỗi khách. Có thêm `id DESC` thì hai đơn cùng `created_at` vẫn có thứ tự cố định, chạy lại không ra đơn khác.

## 2. `LATERAL` với index chỉ đọc 3 đơn mỗi khách

Câu trên phải đọc cả bảng `orders`, kể cả khi một khách có hàng chục nghìn đơn mà ta chỉ cần 3. `LATERAL` chạy subquery một lần cho từng khách và dừng khi đủ `LIMIT`:

```sql
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o WHERE o.customer_id = c.id
  ORDER BY created_at DESC, id DESC LIMIT 3) o;   -- mỗi khách một lần tìm index
```

Cách này cần index `(customer_id, created_at DESC, id DESC)`. Thiếu index thì mỗi khách lại quét bảng một lần, chậm hơn hẳn window function. Nên chọn `ROW_NUMBER` khi báo cáo cần hầu hết khách, và `LATERAL` khi số khách ít hoặc mỗi khách có rất nhiều đơn.

## Câu hỏi nối tiếp

- **Chỉ cần 1 đơn mới nhất thì sao?** PostgreSQL có `DISTINCT ON (customer_id)`, đi kèm `ORDER BY customer_id, created_at DESC`.
- **`ROW_NUMBER` hay `RANK`?** `ROW_NUMBER` cho tối đa 3 dòng mỗi khách; `RANK` có thể cho nhiều hơn khi đồng hạng.
- **Bẫy:** `GROUP BY customer_id` kèm `LIMIT 3` chỉ trả về 3 khách, vì `LIMIT` cắt trên toàn bộ kết quả.
