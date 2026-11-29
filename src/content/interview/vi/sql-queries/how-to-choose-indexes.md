---
title: "Bạn đánh index cho một bảng như thế nào: dựa vào đâu, đánh cột nào, bao nhiêu là đủ?"
level: mid
access: pro
order: 460
subtopic: indexes
tags: [index, performance, query-tuning]
posts: [index-ben-trong-b-tree-clustered-heap, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, covering-index-and-scan-types, why-index-not-used-sargable-query, add-index-on-large-production-table]
---

## Trả lời ngắn

Index đi **theo truy vấn**, không theo bảng: lấy danh sách **query thật hay chạy và chậm nhất** (`pg_stat_statements`, slow query log), rồi với mỗi query thiết kế **một composite index** theo thứ tự **cột lọc bằng (`=`) → cột lọc khoảng hoặc sắp xếp → cột chỉ để đọc** (nếu muốn covering). Xác nhận bằng `EXPLAIN ANALYZE`. Mỗi index làm **mọi lệnh ghi chậm hơn** và tốn RAM, nên gộp index trùng tiền tố và xoá index không ai dùng.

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

- Cột so sánh **bằng** trước, vì sau một cột **khoảng** (`>`, `BETWEEN`, `LIKE 'a%'`) các cột sau không còn dùng để seek.
- Cột `ORDER BY` đặt ngay sau các cột bằng thì bỏ được bước sort và `LIMIT` dừng sớm.
- "Cột chọn lọc cao lên đầu" chỉ là mẹo phụ; khớp hình dạng query quan trọng hơn.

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

## Tóm tắt

- Index theo query thật, đo bằng `pg_stat_statements`/slow log.
- Thứ tự: bằng → khoảng/sắp xếp → cột đọc thêm.
- Kiểm bằng `EXPLAIN ANALYZE`, không đoán.
- Mỗi index tốn ghi và RAM: gộp trùng, xoá cái không dùng.
- Index foreign key ở bảng con.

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
