---
title: "Lấy 3 đơn mới nhất của mỗi khách hàng (top-N mỗi nhóm) thế nào?"
level: mid
access: free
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
---

## Trả lời ngắn

Cách phổ biến: **đánh số trong từng nhóm** bằng `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC)` rồi lọc `rn <= 3` ở truy vấn ngoài. Khi **mỗi khách rất nhiều đơn**, `LATERAL` với index `(customer_id, created_at DESC)` nhanh hơn nhiều.

```mermaid
flowchart TD
  Q["Top 3 đơn<br/>mỗi khách"] -->|"hầu hết khách, ít đơn"| W["ROW_NUMBER<br/>PARTITION BY khách"]
  W --> F["Lọc rn ≤ 3<br/>ở truy vấn ngoài"]
  Q -->|"ít khách, nhiều đơn"| L["LATERAL + index<br/>khách, ngày giảm dần"]
  L --> R["Đọc 3 entry<br/>mỗi khách rồi dừng"]
```

**3 ý phải nói:**

1. **`ROW_NUMBER() OVER (PARTITION BY ...)`** rồi lọc `rn <= N` ở **truy vấn ngoài**.
2. **`LATERAL` + index composite** khi ít nhóm, nhiều dòng mỗi nhóm: chỉ đọc N entry mỗi nhóm.
3. Thêm **cột phân định** vào `ORDER BY`; chọn **`ROW_NUMBER` hay `RANK`** theo yêu cầu đồng hạng.

## 1. Viết bằng window function thế nào?

```sql
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;
```

Phải bọc subquery: window function tính **sau** `WHERE`, nên không lọc `rn` cùng cấp được.

## 2. Viết bằng `LATERAL` thế nào?

```sql
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o
  WHERE o.customer_id = c.id
  ORDER BY created_at DESC LIMIT 3) o;   -- mỗi khách một lần seek index
```

PostgreSQL và MySQL 8.0.14+ đều có `LATERAL`.

## 3. Chọn cách nào?

| Tiêu chí | Window function | `LATERAL` + index |
|---|---|---|
| Đọc | Toàn bộ `orders` (hoặc phần đã lọc), sort rồi bỏ phần lớn | 3 dòng mỗi khách rồi dừng |
| Hợp khi | Cần hầu hết khách, mỗi khách ít đơn | Trang hiện 50 khách, hoặc mỗi khách hàng nghìn đơn |
| Cần index | Không bắt buộc | `(customer_id, created_at DESC)` |

## 4. Chi tiết nào dễ sai?

- **Thêm `id DESC`** làm cột phân định: hai đơn cùng `created_at` sẽ cho kết quả không ổn định.
- **Chọn hàm xếp hạng**: `ROW_NUMBER` cho đúng 3 dòng; `RANK`/`DENSE_RANK` có thể cho nhiều hơn khi đồng hạng.

## Câu hỏi nối tiếp

- **N = 1 thì sao?** PostgreSQL có `DISTINCT ON (customer_id)`.
- **MySQL 5.7 không có window function?** Biến người dùng hoặc correlated subquery đếm số đơn mới hơn; tốt nhất là nâng cấp.
- **Bẫy:** "`GROUP BY customer_id ORDER BY created_at DESC LIMIT 3`." `LIMIT` áp cho cả kết quả, không theo nhóm.
