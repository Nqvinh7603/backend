---
title: "Cột ít giá trị (status, giới tính) có nên đánh index? Composite index xếp cột đó thế nào?"
level: mid
access: pro
order: 440
subtopic: indexes
tier: extended
tags: [index, selectivity, cardinality, composite-index]
posts: [index-ben-trong-b-tree-clustered-heap]
related: [composite-index-leftmost-prefix, how-to-choose-indexes, why-index-not-used-sargable-query, postgres-index-not-used-like-collation-partial-stats]
quiz:
  question: "Bảng 10 triệu dòng, cột `status` chỉ có ACTIVE/INACTIVE (50/50). Query: `WHERE status = 'ACTIVE' AND created_at > now() - interval '7 days'`. Index nào hợp lý nhất?"
  options:
    - "Index riêng trên `status` vì lọc trước"
    - "`(created_at, status)`, vì cột nhiều giá trị phân biệt luôn phải đứng trước"
    - "`(status, created_at)`, hoặc partial index trên `created_at` chỉ cho dòng ACTIVE"
    - "Không index: planner luôn sequential scan khi cardinality thấp"
  answer: 2
  why: "Index riêng `status` gần như quét nửa bảng. Với `(status, created_at)`, cột `=` đứng trước nên chỉ đọc một khoảng liền gồm các dòng ACTIVE mới; partial index cũng vậy. Đặt `created_at` trước thì phải đi qua cả entry INACTIVE của 7 ngày đó."
  wrong:
    - "`status = 'ACTIVE'` khớp nửa bảng, tức 5 triệu dòng. Index đó gần như không lọc được gì, còn `created_at` phải lọc sau."
    - "Không có luật luôn luôn đó. Cột `=` nên đứng trước cột khoảng, nếu không phải đi qua cả entry INACTIVE của 7 ngày."
    - "Planner chọn theo số dòng ước lượng, không theo cardinality của một cột. Điều kiện 7 ngày đủ chọn lọc để index có ích."
---

## Trả lời ngắn

**Cardinality thấp**: index một cột thường vô ích; dùng composite hoặc partial index.

```mermaid
flowchart LR
  L["Ít giá trị"] --> S{"Lọc được nhiều?"}
  S -->|"không"| X["Seq scan / partial"]
  S -->|"có"| I["B-tree hữu ích"]
```

**3 ý phải nói:**

1. Selectivity: tỷ lệ dòng còn lại sau điều kiện, không phải “có index là nhanh”.
2. Composite: cột `=` trước, cột khoảng hoặc sort sau cùng; cardinality không quyết định thứ tự này.
3. Đọc `EXPLAIN (ANALYZE, BUFFERS)` trước khi thêm index.

## 1. Vì sao index trên `gender` / `is_deleted` hay thất vọng?

Giống danh bạ chỉ chia Nam/Nữ: mở mục lục theo giới tính vẫn phải lật gần nửa cuốn.

- B-tree hữu ích khi predicate **loại được phần lớn** dòng.
- Hai–ba giá trị chiếm đều → cost index + heap fetch có thể **cao hơn** seq scan.
- Exception: bảng cực lớn + **partial index** trên giá trị hiếm (`WHERE is_deleted = true` khi 1% là deleted).

## 2. Composite có cột cardinality thấp?

Thứ tự chuẩn: **cột `=` trước**, rồi khoảng/sort; chi tiết [leftmost prefix](https://steelreed.com/interview/sql-queries/composite-index-leftmost-prefix/).

```sql
-- tenant_id selective, status ít giá trị
CREATE INDEX ON orders (tenant_id, status, created_at DESC);

-- query chỉ lọc ACTIVE
CREATE INDEX ON orders (created_at DESC) WHERE status = 'ACTIVE';
```

`WHERE status = ?` một mình **không seek được** trong index `(tenant_id, status)`: cột đầu không có điều kiện. PostgreSQL 18 có skip scan, nhưng chỉ lợi khi `tenant_id` có ít giá trị phân biệt.

## 3. Phỏng vấn hay hỏi thêm?

- **Covering index** vẫn cần selectivity; index rộng mà quét nửa bảng tốn I/O.
- **Histogram / statistics** lỗi thời: planner bỏ index oan; `ANALYZE` sau bulk load.
- Mẫu chọn index: [how to choose indexes](https://steelreed.com/interview/sql-queries/how-to-choose-indexes/).

## Câu hỏi nối tiếp

- **Index bitmap (Oracle) vs B-tree (PostgreSQL)?** Postgres không có bitmap như Oracle; partial + multicolumn thay thế.
- **`IN (20 status)` thì sao?** Vẫn có thể seq scan; cân nhắc partial cho từng nhóm query thật.
- **Bẫy:** "Query có `WHERE status` thì bắt buộc index `status`." Có thể làm chậm hơn seq scan; đo bằng plan.