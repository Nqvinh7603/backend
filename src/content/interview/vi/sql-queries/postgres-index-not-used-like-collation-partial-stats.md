---
title: "Câu đã sargable, có index, mà PostgreSQL vẫn Seq Scan: `LIKE 'abc%'`, partial index, bảng vừa nạp dữ liệu. Bạn đọc EXPLAIN và sửa thế nào?"
level: senior
access: pro
order: 500
subtopic: indexes
tier: extended
tags: [postgresql, index, explain, collation, partial-index, statistics]
posts: [explain-analyze-postgres-thuc-hanh, index-ben-trong-b-tree-clustered-heap]
related: [why-index-not-used-sargable-query, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java, how-to-choose-indexes]
quiz:
  question: "Database dùng collation `en_US.UTF-8`. Cột `code` có B-tree thường. `WHERE code LIKE 'HD2024%'` vẫn Seq Scan trên bảng 5 triệu dòng. Sửa thế nào?"
  options:
    - "Chạy `VACUUM FULL` để index gọn lại"
    - "Tạo index `(code text_pattern_ops)` hoặc index với `COLLATE \"C\"`"
    - "Đổi thành `ILIKE` để planner chọn index"
    - "Tăng `work_mem` để planner thấy index rẻ hơn"
  answer: 1
  why: "Với collation khác C, thứ tự sắp xếp của B-tree thường không khớp phép so tiền tố của LIKE, nên planner không dùng được nó. Operator class `text_pattern_ops` so từng byte, cho phép LIKE 'abc%' dùng index."
  wrong:
    - "`VACUUM FULL` chỉ ghi lại bảng và index cho gọn, lại khoá cả bảng. Thứ tự sắp của index vẫn không khớp `LIKE`."
    - "`ILIKE` so không phân biệt hoa thường, B-tree thường càng không phục vụ được."
    - "`work_mem` là bộ nhớ cho sort và hash. Nó không làm B-tree theo collation này dùng được cho `LIKE`."
---

## Trả lời ngắn

Kiểm ba chỗ: B-tree theo collation khác C không phục vụ `LIKE 'abc%'`; partial index không khớp được với tham số `$1` trong generic plan; bảng vừa nạp chưa `ANALYZE` nên ước lượng sai.

```mermaid
flowchart TD
  Q["Seq Scan dù có index"] --> A{"LIKE 'abc%'?"}
  A -->|"collation ≠ C"| A1["text_pattern_ops"]
  Q --> B{"Partial index?"}
  B -->|"tham số $1"| B1["Ghi hằng số trong SQL"]
  Q --> C{"rows lệch xa actual?"}
  C -->|"vừa nạp dữ liệu"| C1["ANALYZE bảng"]
```

**3 ý phải nói:**

1. LIKE tiền tố: index `text_pattern_ops`.
2. Partial index: ghi hằng số trong SQL.
3. Nạp dữ liệu lớn xong thì `ANALYZE`.

## 1. B-tree theo collation `en_US` không phục vụ `LIKE 'HD2024%'`

B-tree trên `code` xếp chuỗi theo luật ngôn ngữ của collation, còn `LIKE` so từng ký tự. Với `en_US.UTF-8`, các mã bắt đầu bằng `HD2024` không chắc nằm liền nhau trong index, nên planner bỏ qua nó. `text_pattern_ops` tạo index xếp theo byte:

```sql
EXPLAIN SELECT * FROM invoices WHERE code LIKE 'HD2024%';   -- Seq Scan
CREATE INDEX CONCURRENTLY ON invoices (code text_pattern_ops);
-- Index Cond: ((code ~>=~ 'HD2024') AND (code ~<~ 'HD2025'))
```

Index mới không phục vụ `ORDER BY code` theo collation. Cần cả hai thì giữ cả hai index.

## 2. Generic plan không dùng được partial index

```sql
CREATE INDEX ON jobs (created_at) WHERE status = 'PENDING';
SELECT * FROM jobs WHERE status = $1 ORDER BY created_at LIMIT 50;   -- generic plan: không dùng được
```

Muốn dùng index này, planner phải chứng minh được ngay lúc lập plan rằng query chỉ lấy dòng `PENDING`. Generic plan dùng chung cho mọi giá trị của `$1` nên không chứng minh được. Ghi thẳng `status = 'PENDING'` trong SQL là xong.

## 3. Bảng vừa nạp 3 triệu dòng còn thống kê cũ

Job nạp xong và query chạy ngay, autovacuum chưa kịp `ANALYZE`. Planner thấy file đã lớn lên nhưng không biết các giá trị mới, nên đoán sai số dòng khớp.

```sql
EXPLAIN ANALYZE ...;       -- rows=120 nhưng actual rows=2 800 000: thống kê cũ
ANALYZE jobs;
SELECT most_common_vals, most_common_freqs FROM pg_stats
WHERE tablename = 'jobs' AND attname = 'status';
```

Đặt `ANALYZE` ở cuối mỗi job nạp dữ liệu lớn.

## Câu hỏi nối tiếp

- **Nhanh trong psql, chậm từ Java?** Xem [generic plan và kiểu tham số](https://steelreed.com/interview/sql-queries/query-fast-in-psql-slow-in-java/).
- **Cột `status` 97% là `DONE`?** Lấy `DONE` thì quét cả bảng là đúng; giá trị hiếm thì tạo partial index.
- **Bẫy:** Để `SET enable_seqscan = off` trên production. Query khác chậm theo, nguyên nhân thật vẫn còn. Chỉ bật trong session thử.
