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

Lấy những truy vấn thật tốn thời gian nhất, làm index nhiều cột theo thứ tự: cột `=`, cột khoảng hoặc sắp xếp, cột chỉ đọc. Kiểm lại bằng `EXPLAIN ANALYZE`.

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

## 1. Lấy truy vấn từ `pg_stat_statements`, xếp theo tổng thời gian

Một câu chạy 3 ms nhưng được gọi 2 triệu lần mỗi ngày tốn 6.000 giây. Báo cáo chạy 40 giây, mỗi ngày 10 lần, chỉ tốn 400 giây. Câu đầu đáng đánh index trước, nên xếp theo tổng thời gian (`total_exec_time`). MySQL thì xem slow query log.

## 2. Index nhiều cột cho câu lọc theo khách và trạng thái

```sql
SELECT id, total FROM orders
WHERE customer_id = ? AND status = 'PAID'
ORDER BY created_at DESC LIMIT 20;
CREATE INDEX ON orders (customer_id, status, created_at DESC) INCLUDE (id, total);
-- đọc sẵn đúng thứ tự, dừng sau 20 dòng, khỏi sắp xếp
```

Hai cột so sánh bằng đứng đầu đưa database tới đúng đoạn index chứa đơn `PAID` của một khách, đã xếp sẵn theo `created_at`. `INCLUDE` chứa cột trả về nên thường khỏi đọc bảng. Xem thêm [composite index và leftmost prefix](https://steelreed.com/interview/sql-queries/composite-index-leftmost-prefix/).

## 3. Cột nào nên và không nên có index riêng

Cột chỉ có hai giá trị như `is_deleted` ít khi đáng một index riêng; nên tạo partial index trên cột hay lọc, kèm `WHERE is_deleted = false`. Cột bị bọc hàm như `LOWER(email)` thì viết lại điều kiện hoặc tạo index theo biểu thức. Đã có `(a, b)` thì index `(a)` thường là thừa.

Foreign key ở bảng con nên có index, vì PostgreSQL không tự tạo. Thiếu nó, mỗi lần xoá dòng cha phải quét cả bảng con.

## Câu hỏi nối tiếp

- **Bao nhiêu index là đủ?** Không có số cố định. Bảng ghi nhiều nên giữ ít; xoá index có `idx_scan = 0`, trừ index của `PRIMARY KEY` và `UNIQUE`.
- **Truy vấn có `OR` giữa hai cột?** Hai index riêng, hoặc viết lại thành `UNION` (`UNION ALL` trả hai lần dòng khớp cả hai vế).
- **Bẫy:** Đánh index riêng cho từng cột trong `WHERE` làm `INSERT` chậm, mà đọc hiếm khi nhanh bằng một index nhiều cột khớp truy vấn.
