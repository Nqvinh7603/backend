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

**Đánh số trong từng nhóm** bằng `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC)`, rồi lọc `rn <= 3` ở **truy vấn bọc ngoài**. Mỗi khách rất nhiều đơn thì dùng `LATERAL` với index.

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

## 1. Viết bằng window function thế nào?

Giống chọn 3 bạn điểm cao nhất mỗi lớp: xếp hạng trong từng lớp trước, rồi mới lấy hạng 1–3.

```sql
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;
```

Phải bọc: window function tính **sau** `WHERE`, nên không lọc `rn` cùng cấp được.

## 2. Viết bằng `LATERAL` thế nào?

```sql
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o WHERE o.customer_id = c.id
  ORDER BY created_at DESC LIMIT 3) o;   -- mỗi khách một lần tìm index
```

Cần index `(customer_id, created_at DESC)`. Cách này chỉ đọc 3 dòng mỗi khách, còn window function đọc và sắp xếp cả bảng.

## Câu hỏi nối tiếp

- **N = 1 thì sao?** PostgreSQL có `DISTINCT ON (customer_id)`.
- **`ROW_NUMBER` hay `RANK`?** `ROW_NUMBER` cho đúng 3 dòng; `RANK` có thể cho nhiều hơn khi đồng hạng.
- **Bẫy:** "`GROUP BY customer_id ... LIMIT 3`." `LIMIT` áp cho cả kết quả, không theo nhóm.
