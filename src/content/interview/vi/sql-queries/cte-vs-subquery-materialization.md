---
title: "CTE khác subquery thế nào? Vì sao một CTE có thể làm truy vấn chậm hẳn đi?"
level: mid
access: pro
order: 320
subtopic: window-cte-classics
tier: extended
tags: [cte, subquery, performance]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [recursive-cte-tree-hierarchy, exists-vs-in-vs-join-subquery, planner-row-estimate-statistics]
quiz:
  question: "PostgreSQL 12+: `WITH t AS MATERIALIZED (SELECT * FROM orders) SELECT * FROM t WHERE id = 5`. Vì sao có thể rất chậm?"
  options:
    - "CTE luôn chạy lại một lần cho mỗi dòng của câu ngoài"
    - "CTE được tính hết trước, `id = 5` không đẩy vào được nên không dùng index"
    - "`MATERIALIZED` tạo một bảng thật trên đĩa và phải `ANALYZE` lại"
    - "PostgreSQL không cho dùng index với bảng nằm trong bất kỳ CTE nào"
  answer: 1
  why: "Materialize tính kết quả CTE một lần rồi lọc trên kết quả tạm, nên điều kiện không đẩy xuống index của `orders`. Bỏ `MATERIALIZED` và chỉ dùng một lần thì PostgreSQL 12+ inline CTE như subquery và dùng được index."
  wrong:
    - "CTE `MATERIALIZED` chỉ được tính đúng một lần, rồi câu ngoài đọc lại kết quả đó."
    - "Kết quả chỉ là vùng tạm trong lúc chạy câu lệnh, không phải bảng thật và không có gì để `ANALYZE`."
    - "Bên trong CTE vẫn dùng index bình thường. Vấn đề là điều kiện ở câu ngoài không được đẩy vào trong."
---

## Trả lời ngắn

CTE (`WITH ...`) là subquery có tên, dễ đọc, dùng lại được và viết đệ quy được. Khi bị materialize, nó được tính hết trước nên điều kiện bên ngoài không tới được index.

```mermaid
flowchart TD
  C["CTE: WITH t AS ..."] -->|"PG 12+, dùng một lần"| I["Inline như subquery"]
  C -->|"dùng 2+ lần hoặc MATERIALIZED"| M["Materialize<br/>tính một lần"]
  I --> F["Đẩy điều kiện,<br/>dùng index"]
  M --> S["Lọc trên kết quả tạm<br/>có thể rất chậm"]
```

**3 ý phải nói:**

1. Logic như subquery.
2. Materialize chặn lọc và index.
3. PostgreSQL 12+ gộp CTE dùng một lần.

## 1. Lọc khách 42 trước hay sau khi tính CTE

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
-- materialize: tính đủ 30 ngày rồi mới lọc khách 42
-- gộp (inline): dùng index customer_id đi thẳng tới khách 42
```

Câu này chỉ cần đơn của một khách. Nếu database materialize `recent`, nó gom đơn 30 ngày của mọi khách vào vùng tạm, rồi dò từng dòng để tìm khách 42. Vùng tạm không có index.

Nếu database gộp CTE vào câu ngoài, hai điều kiện nằm chung một chỗ và index `customer_id` dùng được ngay. Kết quả hai cách giống nhau, thời gian chạy có thể chênh rất xa.

## 2. Khi nào PostgreSQL và MySQL materialize CTE

| Database | Hành vi |
|---|---|
| PostgreSQL ≤ 11 | luôn materialize |
| PostgreSQL 12+ | gộp nếu không đệ quy và chỉ dùng một lần; dùng hai lần thì materialize |
| MySQL 8 | optimizer tự chọn |

Ở PostgreSQL 12+, bạn ép được bằng `AS MATERIALIZED` hoặc `AS NOT MATERIALIZED`.

## 3. Tìm `CTE Scan` trong `EXPLAIN ANALYZE`

Truy vấn chậm hẳn sau một lần refactor thường do CTE vừa được tham chiếu thêm lần thứ hai, nên PostgreSQL chuyển từ gộp sang materialize. Mở `EXPLAIN ANALYZE`, tìm node `CTE Scan` có `Rows Removed by Filter` rất lớn. Gặp thì thử `AS NOT MATERIALIZED`, hoặc đưa điều kiện vào trong CTE.

## Câu hỏi nối tiếp

- **Khi nào nên materialize?** Khi một phép tính tốn kém được dùng nhiều lần và chỉ nên chạy một lần.
- **Báo cáo nhiều bước nên dùng gì?** Bảng tạm, vì tạo được index và chạy `ANALYZE` cho từng bước.
- **Bẫy:** Đổi subquery sang CTE để mong có cache cho nhanh. Phần được tính trước đó có thể chính là chỗ làm truy vấn chậm.
