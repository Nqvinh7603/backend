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

Cột ít giá trị, chia đều thì index riêng thường vô ích. Đưa nó vào composite index, hoặc tạo partial index cho giá trị hiếm.

```mermaid
flowchart LR
  L["Ít giá trị"] --> S{"Lọc được nhiều?"}
  S -->|"không"| X["Seq scan / partial"]
  S -->|"có"| I["B-tree hữu ích"]
```

**3 ý phải nói:**

1. Điều kiện lọc càng nhiều, index càng có ích.
2. Composite: cột `=` trước, cột khoảng hoặc sort sau.
3. Đọc `EXPLAIN (ANALYZE, BUFFERS)` trước khi thêm index.

## 1. Index riêng trên `status` vẫn phải đọc nửa bảng

Bảng `orders` có 10 triệu dòng, một nửa là `ACTIVE`. Với `WHERE status = 'ACTIVE'`, index trả về 5 triệu vị trí, rồi PostgreSQL còn phải vào bảng lấy từng dòng. Đọc tuần tự cả bảng thường rẻ hơn, nên planner chọn Seq Scan.

Dữ liệu lệch thì khác. Nếu chỉ 1% số dòng có `is_deleted = true` và query cần đúng các dòng đó, partial index `WHERE is_deleted = true` vừa nhỏ vừa lọc tốt.

## 2. Trong composite index, cột có điều kiện `=` đứng trước

```sql
-- tenant_id selective, status ít giá trị
CREATE INDEX ON orders (tenant_id, status, created_at DESC);

-- query chỉ lọc ACTIVE
CREATE INDEX ON orders (created_at DESC) WHERE status = 'ACTIVE';
```

Index đầu hợp với query lọc theo tenant và status rồi lấy đơn mới nhất. Nếu query nào cũng cố định `ACTIVE` thì index thứ hai gọn hơn.

Chỉ có `WHERE status = ?` thì không seek được trong index đầu, vì `tenant_id` đứng trước mà không có điều kiện ([leftmost prefix](https://steelreed.com/interview/sql-queries/composite-index-leftmost-prefix/)). PostgreSQL 18 trở lên có skip scan, nhưng chỉ lợi khi `tenant_id` có ít giá trị phân biệt.

## 3. Thống kê cũ làm planner bỏ qua index tốt

Planner đoán số dòng khớp từ thống kê của bảng. Vừa nạp nhiều dữ liệu thì chạy `ANALYZE` rồi xem lại plan. Cách chọn index từ query thật nằm ở câu [how to choose indexes](https://steelreed.com/interview/sql-queries/how-to-choose-indexes/).

## Câu hỏi nối tiếp

- **PostgreSQL có bitmap index như Oracle không?** Không. Nó dựng bitmap lúc chạy từ các B-tree; hay dùng partial và composite index thay thế.
- **`IN` với 20 status thì sao?** Khớp nhiều dòng thì vẫn Seq Scan; cân nhắc partial index cho nhóm status hay được hỏi.
- **Bẫy:** Thấy `WHERE status` là tạo ngay index `status`. Ghi chậm hơn, còn query có khi vẫn Seq Scan.
