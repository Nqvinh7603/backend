---
title: "Bạn đánh index cho một bảng như thế nào: dựa vào đâu, đánh cột nào, bao nhiêu là đủ?"
level: mid
access: pro
order: 460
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
---

## Trả lời ngắn

Index đi **theo truy vấn**, không theo bảng: lấy các **query thật hay chạy và chậm nhất**, thiết kế **composite index** theo thứ tự **cột `=` → cột khoảng/sắp xếp → cột chỉ để đọc**, rồi xác nhận bằng `EXPLAIN ANALYZE`.

```mermaid
flowchart TD
  S["pg_stat_statements,<br/>slow query log"] --> Q["Query hay chạy,<br/>chậm nhất"]
  Q --> C["Composite index:<br/>= → khoảng → cột đọc"]
  C --> E["Xác nhận bằng<br/>EXPLAIN ANALYZE"]
  E --> G["Gộp index trùng,<br/>xoá index thừa"]
```

**3 ý phải nói:**

1. Index **theo query thật**, đo bằng `pg_stat_statements`/slow log, kiểm bằng **`EXPLAIN ANALYZE`**, không đoán.
2. Thứ tự cột: **bằng → khoảng/sắp xếp → cột đọc thêm** (nếu muốn covering).
3. Mỗi index **tốn ghi và RAM**: gộp index trùng tiền tố, xoá cái không dùng; nhớ **index foreign key ở bảng con**.

## 1. Lấy danh sách query cần phục vụ ở đâu?

- **PostgreSQL**: `pg_stat_statements`, sắp theo `total_exec_time` (tổng thời gian, không chỉ query chậm nhất một lần).
- **MySQL**: slow query log, hoặc `performance_schema.events_statements_summary_by_digest`.
- Ưu tiên query **chạy nhiều × mỗi lần tốn**, cộng các query nằm trên đường đi của API quan trọng.

## 2. Xếp cột trong composite index thế nào?

```sql
-- Query: đơn của một khách theo trạng thái, mới nhất trước
SELECT id, total FROM orders
WHERE customer_id = ? AND status = 'PAID'
ORDER BY created_at DESC LIMIT 20;

CREATE INDEX idx_orders_cust_status_created
  ON orders (customer_id, status, created_at DESC) INCLUDE (total);  -- INCLUDE: PostgreSQL 11+
-- Plan: Index Only Scan, dừng sau 20 dòng, không Sort
```

Cột **bằng** trước, rồi cột `ORDER BY` hoặc **khoảng**, nên plan bỏ được Sort và `LIMIT` dừng sớm. Vì sao thứ tự này đúng, xem câu [composite index và leftmost prefix](/interview/sql-queries/composite-index-leftmost-prefix/).

## 3. Cột nào không nên (hoặc không cần) đánh index?

| Trường hợp | Lý do |
|---|---|
| Cột ít giá trị (`is_deleted`, `gender`) đứng một mình | Planner vẫn chọn Seq Scan; dùng **partial index** `WHERE is_deleted = false` |
| Bảng nhỏ vài nghìn dòng | Quét cả bảng rẻ hơn |
| Cột bị bọc hàm trong `WHERE` | Index thường không dùng được; viết lại điều kiện hoặc dùng **expression index** |
| Index `(a)` khi đã có `(a, b)` | Trùng tiền tố, tốn ghi |

## 4. Bao nhiêu index là đủ?

- Không có con số cố định; bảng ghi nhiều (log, event) nên giữ **ít index**, bảng đọc nhiều chịu được nhiều hơn.
- **Foreign key** nên có index ở bảng con: không có thì `DELETE` bảng cha và join quét cả bảng con (PostgreSQL không tự tạo).
- Định kỳ tìm index không dùng: `pg_stat_user_indexes.idx_scan = 0` (theo dõi đủ một chu kỳ nghiệp vụ, cả replica).

## Câu hỏi nối tiếp

- **Thêm index trên bảng lớn đang chạy?** `CREATE INDEX CONCURRENTLY` (PostgreSQL) hoặc online DDL (MySQL), xem câu riêng.
- **Query có `OR` giữa hai cột?** Hai index riêng để planner dùng BitmapOr, hoặc viết lại thành `UNION ALL`.
- **Bẫy:** "Cột nào có trong `WHERE` thì đánh một index riêng." Nhiều index một cột hiếm khi bằng một composite index khớp query.

::::deep[Chi phí ghi của index và cách đo trước khi thêm]
Mỗi `INSERT` phải thêm entry vào **mọi** index của bảng; `UPDATE` đổi cột có index cũng vậy. Ở PostgreSQL, `UPDATE` chỉ được tối ưu **HOT** (không đụng index) khi không cột nào có index bị đổi và trang còn chỗ; thêm index vào cột hay update làm mất HOT, bảng và index phình nhanh hơn.

Cách thử an toàn:

1. Dựng bản sao dữ liệu cỡ thật (hoặc staging có dữ liệu thật đã ẩn danh).
2. Chạy `EXPLAIN (ANALYZE, BUFFERS)` trước và sau khi tạo index, so số buffer đọc.
3. Đo tốc độ ghi bằng tải giả lập (pgbench với script riêng).
4. Trên PostgreSQL có thể thử "index giả định" bằng extension **HypoPG** trước khi tạo thật.

MySQL InnoDB: mọi secondary index chứa sẵn **primary key** ở lá, nên primary key dài (UUID dạng chuỗi) làm mọi index to theo; dùng khoá ngắn hoặc UUID nhị phân sắp theo thời gian (UUIDv7).
::::
