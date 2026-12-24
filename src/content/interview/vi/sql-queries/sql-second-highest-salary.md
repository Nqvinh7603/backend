---
title: "Viết SQL lấy mức lương cao thứ 2 (hay thứ N), tính cả đồng hạng, không có thì trả NULL?"
level: mid
access: pro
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
  wrong:
    - "OFFSET bỏ dòng chứ không bỏ giá trị. Bỏ dòng đầu (100) thì dòng kế vẫn là 100."
    - "Có ba dòng nên dòng thứ hai luôn tồn tại. Mà ở đây cũng có đủ hai mức khác nhau là 100 và 90."
    - "OFFSET không đòi `DISTINCT`. Câu lệnh hợp lệ, chỉ là trả về sai ý muốn."
---

## Trả lời ngắn

Lấy các mức lương **khác nhau** (`DISTINCT`), xếp giảm dần, bỏ mức đầu và lấy một; **bọc trong subquery** để thiếu mức thì ra **NULL**. Cách tổng quát hơn là **`DENSE_RANK()`**.

```mermaid
flowchart TD
  S["Lương: 100, 100, 90"] --> D["DISTINCT: 100, 90"]
  D --> O["ORDER BY DESC<br/>OFFSET 1 LIMIT 1"]
  O -->|"đủ mức"| R["Kết quả: 90"]
  O -->|"không đủ mức"| N["Subquery vô hướng<br/>trả NULL"]
```


**3 ý phải nói:**

1. `DISTINCT` + `OFFSET`, bọc subquery.
2. `DENSE_RANK` xử lý đồng hạng.
3. Không có mức thứ hai thì trả NULL.

## 1. Có những cách viết nào?

Giống xếp giải cuộc thi: hai bạn cùng 100 điểm cùng hạng nhất, bạn 90 điểm là hạng nhì, không phải hạng ba.

```sql
-- Cách 1: DISTINCT + OFFSET, bọc để ra NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC LIMIT 1 OFFSET 1) AS second_highest;
-- Cách 2: DENSE_RANK, dễ mở rộng
SELECT MAX(salary) FROM
  (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk FROM employee) t
WHERE rk = 2;
```

## 2. Đồng hạng thì sao?

Lương `[100, 100, 90]`: cao thứ 2 là **90**.

| Hàm | Kết quả |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 → hạng 2 là 100 (sai) |
| `RANK` | 1, 1, 3 → không có hạng 2 |
| `DENSE_RANK` | 1, 1, 2 → hạng 2 là 90 (đúng) |

## 3. Không có mức thứ hai thì trả gì?

Phải trả **một dòng NULL**. Subquery vô hướng rỗng và `MAX()` trên tập rỗng đều ra NULL; dùng `LIMIT/OFFSET` trần thì ra 0 dòng.

## Câu hỏi nối tiếp

- **Cao thứ 2 của mỗi phòng ban?** `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- **Lương có NULL?** PostgreSQL xếp NULL lên đầu khi `DESC`; thêm `WHERE salary IS NOT NULL`.
- **Bẫy:** "`ORDER BY salary DESC LIMIT 1 OFFSET 1` là đủ." Thiếu `DISTINCT` thì với `[100, 100, 90]` nó ra 100.
