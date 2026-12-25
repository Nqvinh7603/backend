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

**CTE** (`WITH ...`) là subquery **có tên**: dễ đọc, dùng lại, có thể **đệ quy**. Bẫy: CTE bị **materialize** (tính trước thành bảng tạm) thì mất index, có thể rất chậm.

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

## 1. Materialize gây chậm thế nào?

Giống in cả danh bạ ra giấy rồi mới tìm một người, thay vì tra thẳng mục lục.

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
-- materialize: tính đủ 30 ngày rồi mới lọc khách 42
-- gộp (inline): dùng index customer_id đi thẳng tới khách 42
```

## 2. Mỗi database xử lý CTE ra sao?

| Database | Hành vi |
|---|---|
| PostgreSQL ≤ 11 | luôn materialize |
| PostgreSQL 12+ | gộp nếu không đệ quy và chỉ dùng **một lần**; dùng hai lần thì materialize |
| MySQL 8 | optimizer tự chọn |

PostgreSQL cho ép bằng `AS MATERIALIZED` / `AS NOT MATERIALIZED`.

## 3. Refactor xong chậm hẳn thì tìm gì?

Thường một CTE đổi từ gộp sang materialize (vì thêm lần dùng thứ hai). Mở `EXPLAIN ANALYZE`, tìm node `CTE Scan` trả nhiều dòng rồi bị lọc mạnh.

## Câu hỏi nối tiếp

- **Khi nào muốn materialize?** Khi một phép tính tốn kém được dùng nhiều lần, chỉ nên tính một lần.
- **Báo cáo nhiều bước nên dùng gì?** Bảng tạm, tạo index, chạy `ANALYZE` cho từng bước.
- **Bẫy:** "CTE luôn được cache nên nhanh hơn subquery." Materialize có thể chính là nguyên nhân chậm.
