---
title: "CTE khác subquery thế nào? Vì sao một CTE có thể làm truy vấn chậm hẳn đi?"
level: mid
access: pro
order: 210
tags: [cte, subquery, performance]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [recursive-cte-tree-hierarchy, exists-vs-in-vs-join-subquery, planner-row-estimate-statistics]
---

## Trả lời ngắn

CTE (`WITH ...`) là một subquery được đặt tên, viết trước câu chính, dùng lại được nhiều lần và có thể đệ quy; về logic nó tương đương subquery. Khác biệt nằm ở cách thực thi: nếu CTE bị **materialize** (tính một lần, lưu kết quả tạm), planner không đẩy được điều kiện lọc vào bên trong và không dùng được index của bảng gốc, nên có thể chậm hàng trăm lần.

## Giải thích sâu

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
```

- **PostgreSQL ≤ 11:** CTE luôn là "optimization fence" — tính toàn bộ 30 ngày đơn hàng rồi mới lọc `customer_id = 42`.
- **PostgreSQL 12+:** CTE không đệ quy, không có side effect và chỉ được tham chiếu **một lần** sẽ được inline như subquery. Tham chiếu hai lần trở lên → materialize. Điều khiển bằng `AS MATERIALIZED` / `AS NOT MATERIALIZED`.
- **MySQL 8:** optimizer tự chọn merge hoặc materialize (có thể có index tự động trên bảng tạm).

Vì vậy "chậm 500 lần sau khi refactor/nâng cấp" thường là: một CTE từ chỗ được inline thành materialize (vì thêm tham chiếu thứ hai), hoặc ngược lại ước lượng dòng bị sai. Kiểm tra `EXPLAIN ANALYZE` tìm node `CTE Scan` với số dòng lớn rồi lọc mạnh.

**Bảng tạm cho báo cáo nhiều bước:** khi một câu lớn có 6–7 CTE và planner ước lượng sai ở bước giữa, tách thành `CREATE TEMP TABLE ... AS`, thêm index, chạy `ANALYZE` trên bảng tạm, rồi chạy bước tiếp theo. Planner có thống kê thật cho từng bước, dễ debug và đo từng phần. Đổi lại: nhiều round-trip, cần chạy trong cùng session/connection (cẩn thận với PgBouncer transaction mode).

## Mẹo trả lời / Câu hỏi nối tiếp

- CTE làm câu dễ đọc; dùng `MATERIALIZED` có chủ đích khi muốn tính một lần một biểu thức tốn kém.
- CTE có `INSERT/UPDATE/DELETE ... RETURNING` (writable CTE) luôn được thực thi.
- Hỏi tiếp: "CTE đệ quy dùng làm gì?" → duyệt cây, đồ thị.
- **Hiểu lầm thường gặp:** "CTE luôn được cache nên nhanh hơn subquery" — materialize có thể là nguyên nhân chậm chứ không phải lợi thế.
