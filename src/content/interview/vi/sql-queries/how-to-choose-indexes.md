---
title: "Bạn đánh index cho một bảng như thế nào: dựa vào đâu, đánh cột nào, bao nhiêu là đủ?"
level: mid
access: pro
order: 470
subtopic: indexes
tags: [index, performance, query-tuning]
posts: [index-ben-trong-b-tree-clustered-heap, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, covering-index-and-scan-types, why-index-not-used-sargable-query, add-index-on-large-production-table]
quiz:
  question: "Query hay chạy: `WHERE tenant_id = ? AND status = ? ORDER BY created_at DESC LIMIT 20`. Index nào hợp nhất?"
  options:
    - "`(created_at, tenant_id, status)`"
    - "Ba index riêng trên `tenant_id`, `status`, `created_at`"
    - "`(tenant_id, status, created_at)`"
    - "`(status, created_at, tenant_id)`"
  answer: 2
  why: "Thứ tự chuẩn là cột `=` trước, cột sắp xếp sau: seek đúng `tenant_id` + `status` rồi đọc sẵn theo `created_at`, dừng sau 20 dòng. Đặt `created_at` lên đầu hay chen giữa thì phải quét qua dòng của tenant khác."
  wrong:
    - "`created_at` đứng đầu thì không seek được theo tenant: phải quét theo thời gian qua dòng của mọi tenant khác."
    - "Ghép nhiều index (bitmap) không giữ thứ tự `created_at`, nên phải lấy hết dòng khớp rồi sort mới ra 20 dòng."
    - "Thiếu `tenant_id` ở đầu nên phải quét các dòng cùng `status` của mọi tenant theo thời gian cho tới khi đủ 20."
---

## Trả lời ngắn

Index đi **theo truy vấn**: lấy **truy vấn thật hay chạy nhất**, làm index nhiều cột theo thứ tự **`=` → khoảng/sắp xếp → cột chỉ đọc**, rồi kiểm bằng `EXPLAIN ANALYZE`.

```mermaid
flowchart TD
  S["pg_stat_statements,<br/>slow query log"] --> Q["Query hay chạy,<br/>chậm nhất"]
  Q --> C["Composite index:<br/>= → khoảng → cột đọc"]
  C --> E["Xác nhận bằng<br/>EXPLAIN ANALYZE"]
  E --> G["Gộp index trùng,<br/>xoá index thừa"]
```



**3 ý phải nói:**

1. Theo truy vấn thật, có số đo.
2. Bằng, khoảng/sắp xếp, cột đọc.
3. Index foreign key ở bảng con.

## 1. Lấy danh sách truy vấn ở đâu?

Giống mở thêm làn đường: mở ở đoạn đông xe nhất cả ngày, không mở theo cảm giác.

- PostgreSQL: `pg_stat_statements`, xếp theo **tổng thời gian**.
- MySQL: slow query log.

## 2. Xếp cột thế nào?

```sql
SELECT id, total FROM orders
WHERE customer_id = ? AND status = 'PAID'
ORDER BY created_at DESC LIMIT 20;
CREATE INDEX ON orders (customer_id, status, created_at DESC) INCLUDE (total);
-- đọc sẵn đúng thứ tự, dừng sau 20 dòng, khỏi sắp xếp
```

Chi tiết thứ tự cột xem câu [composite index và leftmost prefix](https://steelreed.com/interview/sql-queries/composite-index-leftmost-prefix/).

## 3. Cột nào không cần index riêng?

| Trường hợp | Làm gì |
|---|---|
| Cột ít giá trị (`is_deleted`) | partial index `WHERE is_deleted = false` |
| Cột bị bọc hàm trong `WHERE` | viết lại điều kiện hoặc index theo biểu thức |
| Đã có `(a, b)` | bỏ `(a)` |

## Câu hỏi nối tiếp

- **Bao nhiêu index là đủ?** Không có số cố định; bảng ghi nhiều giữ ít, và xoá index có `idx_scan = 0`.
- **Truy vấn có `OR` giữa hai cột?** Hai index riêng, hoặc viết lại thành `UNION` (`UNION ALL` trả hai lần dòng khớp cả hai vế).
- **Bẫy:** "Cột nào có trong `WHERE` thì đánh một index riêng." Nhiều index một cột hiếm khi bằng một index nhiều cột khớp truy vấn.
