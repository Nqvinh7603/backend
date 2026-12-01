---
title: "CTE khác subquery thế nào? Vì sao một CTE có thể làm truy vấn chậm hẳn đi?"
level: mid
access: pro
order: 320
subtopic: window-cte-classics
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
---

## Trả lời ngắn

**CTE** (`WITH ...`) là subquery **được đặt tên**: logic giống hệt, đọc dễ hơn, dùng lại được và có thể **đệ quy**. Khác ở cách chạy: CTE bị **materialize** thì planner không đẩy được điều kiện lọc vào trong, không dùng được index bảng gốc, có thể chậm hàng trăm lần.

```mermaid
flowchart TD
  C["CTE: WITH t AS ..."] -->|"PG 12+, dùng một lần"| I["Inline như subquery"]
  C -->|"dùng 2+ lần hoặc MATERIALIZED"| M["Materialize<br/>tính một lần"]
  I --> F["Đẩy điều kiện,<br/>dùng index"]
  M --> S["Lọc trên kết quả tạm<br/>có thể rất chậm"]
```

**3 ý phải nói:**

1. CTE là **subquery có tên**, logic như nhau; hơn ở chỗ dễ đọc, dùng lại và **đệ quy**.
2. **Materialize chặn đẩy điều kiện** và index; PostgreSQL 12+ **inline CTE dùng một lần**, ép bằng `[NOT] MATERIALIZED`.
3. Thấy **`CTE Scan` lọc mạnh** trong plan là dấu hiệu; báo cáo nhiều bước dùng **bảng tạm + `ANALYZE`**.

## 1. Materialize gây chậm thế nào?

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
-- Materialize: tính đủ 30 ngày đơn hàng rồi mới lọc customer_id = 42
-- Inline: dùng index (customer_id, ...) đi thẳng tới 1 khách
```

## 2. Mỗi database xử lý CTE ra sao?

| Database | Hành vi |
|---|---|
| PostgreSQL ≤ 11 | CTE luôn là "rào tối ưu" (optimization fence), luôn materialize |
| PostgreSQL 12+ | Inline nếu không đệ quy, không side effect, chỉ tham chiếu **một lần**; từ hai lần trở lên thì materialize |
| MySQL 8 | Optimizer tự chọn merge hoặc materialize (có thể tự tạo index trên bảng tạm) |

PostgreSQL cho ép bằng `AS MATERIALIZED` / `AS NOT MATERIALIZED`.

## 3. Vì sao "refactor xong chậm 500 lần"?

Thường do một CTE **đổi từ inline sang materialize** (vì thêm tham chiếu thứ hai), hoặc ước lượng số dòng bị sai. Mở `EXPLAIN ANALYZE`, tìm node **`CTE Scan`** trả nhiều dòng rồi bị lọc mạnh.

## 4. Báo cáo nhiều bước nên dùng gì?

Khi câu có 6–7 CTE và planner đoán sai ở bước giữa, tách ra **bảng tạm**:

```sql
CREATE TEMP TABLE step1 AS SELECT ...;
CREATE INDEX ON step1 (customer_id);
ANALYZE step1;   -- planner có thống kê thật cho bước sau
```

- **Lợi**: thống kê đúng từng bước, dễ đo và debug.
- **Giá**: nhiều round-trip, phải cùng session (cẩn thận PgBouncer transaction mode).

## 5. Ngoài hiệu năng, CTE hơn subquery ở đâu?

| Tiêu chí | Subquery | CTE |
|---|---|---|
| Dễ đọc | Lồng nhiều tầng thì phải đọc từ trong ra | Đọc từ trên xuống theo từng bước có tên |
| Dùng lại | Phải chép lại | Tham chiếu nhiều lần trong một câu |
| Đệ quy | Không | `WITH RECURSIVE` cho cây, đồ thị |
| Phạm vi | Ngay chỗ viết | Chỉ trong câu lệnh đó, không phải view hay bảng tạm |

## Câu hỏi nối tiếp

- **Khi nào muốn materialize?** Khi một biểu thức tốn kém được dùng nhiều lần và chỉ nên tính một lần.
- **Writable CTE có bị bỏ qua không?** Không, CTE có `INSERT/UPDATE/DELETE ... RETURNING` luôn được thực thi.
- **CTE đệ quy dùng làm gì?** Duyệt cây, đồ thị.
- **Bẫy:** "CTE luôn được cache nên nhanh hơn subquery." Materialize có thể chính là nguyên nhân chậm.
