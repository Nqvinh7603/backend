---
title: "Viết SQL lấy mức lương cao thứ 2 (hay thứ N), tính cả đồng hạng, không có thì trả NULL?"
level: mid
access: free
order: 330
subtopic: window-cte-classics
tags: [sql-interview, window-function]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, sql-top-n-per-group, sql-null-pitfalls-not-in-avg]
quiz:
  question: "Lương: 100, 100, 90. `SELECT salary FROM emp ORDER BY salary DESC LIMIT 1 OFFSET 1` (không `DISTINCT`) trả về gì?"
  options:
    - "90, vì OFFSET tự bỏ qua giá trị trùng"
    - "NULL, vì không đủ hai mức lương khác nhau"
    - "100, vì dòng thứ hai vẫn là mức 100 bị trùng"
    - "Báo lỗi, vì OFFSET phải đi kèm `DISTINCT`"
  answer: 2
  why: "Không có `DISTINCT` thì OFFSET 1 chỉ bỏ dòng đầu, dòng thứ hai vẫn là 100. Phải lấy `DISTINCT salary` (hoặc dùng `DENSE_RANK`) mới ra mức cao thứ 2 là 90."
---

## Trả lời ngắn

Lấy các mức lương **khác nhau**, xếp giảm dần, bỏ N−1 mức đầu và lấy một: `SELECT DISTINCT salary ... ORDER BY salary DESC LIMIT 1 OFFSET N-1`, **bọc trong subquery vô hướng** để thiếu mức thì ra **NULL**. Cách tổng quát hơn là **`DENSE_RANK()`**.

```mermaid
flowchart TD
  S["Lương: 100, 100, 90"] --> D["DISTINCT: 100, 90"]
  D --> O["ORDER BY DESC<br/>OFFSET 1 LIMIT 1"]
  O -->|"đủ mức"| R["Kết quả: 90"]
  O -->|"không đủ mức"| N["Subquery vô hướng<br/>trả NULL"]
```

**3 ý phải nói:**

1. **`DISTINCT` + `ORDER BY DESC` + `OFFSET N-1`**, bọc **subquery vô hướng** để không đủ N mức thì ra **NULL** thay vì rỗng.
2. **`DENSE_RANK`** xử lý đồng hạng và mở rộng theo nhóm; **`ROW_NUMBER` và `RANK` sai** khi có đồng hạng.
3. Lương có NULL thì **lọc NULL** hoặc `NULLS LAST`; **index trên `salary`** giúp chỉ đọc vài entry đầu.

## 1. Có những cách viết nào?

```sql
-- Cách 1: DISTINCT + OFFSET, bọc để ra NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC LIMIT 1 OFFSET 1) AS second_highest;

-- Cách 2: DENSE_RANK, dễ mở rộng theo phòng ban
SELECT MAX(salary) AS nth
FROM (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk FROM employee) t
WHERE rk = 2;

-- Cách 3: không window function, chỉ cho N = 2
SELECT MAX(salary) FROM employee WHERE salary < (SELECT MAX(salary) FROM employee);
```

## 2. Đồng hạng thì sao?

Lương `[100, 100, 90]`: cao thứ 2 là **90**.

| Hàm | Kết quả với `[100, 100, 90]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 → hạng 2 là 100 (sai) |
| `RANK` | 1, 1, 3 → không có hạng 2 |
| `DENSE_RANK` | 1, 1, 2 → hạng 2 là 90 (đúng) |

## 3. Không có mức thứ hai thì trả gì?

Chỉ một nhân viên thì phải trả **một dòng NULL**:

- `MAX()` trên tập rỗng và **subquery vô hướng rỗng** đều cho NULL.
- Chỉ dùng `LIMIT/OFFSET` trần thì trả **0 dòng**.

## 4. Lương có NULL thì sao?

PostgreSQL xếp NULL **lên đầu** khi `DESC`. Thêm `WHERE salary IS NOT NULL` hoặc `NULLS LAST`.

## Câu hỏi nối tiếp

- **Cao thứ 2 của mỗi phòng ban?** `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- **MySQL viết `OFFSET N-1` được không?** Không, `LIMIT/OFFSET` chỉ nhận hằng số hoặc tham số; tính sẵn ở ứng dụng hoặc trong routine.
- **Nên hỏi gì trước khi viết?** "Thứ 2" theo giá trị hay theo người.
- **Bẫy:** "`ORDER BY salary DESC LIMIT 1 OFFSET 1` là đủ." Sai khi có đồng hạng và khi không có dòng thứ hai.
