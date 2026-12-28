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

Lấy các mức lương khác nhau bằng `DISTINCT`, xếp giảm dần, bỏ mức đầu và lấy một. Bọc trong subquery để thiếu mức thì ra NULL. Cách tổng quát hơn là `DENSE_RANK()`.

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

## 1. Lấy mức lương thứ 2 bằng `OFFSET` hoặc `DENSE_RANK`

Ba nhân viên có lương 100, 100, 90. Đề hỏi mức lương cao thứ 2, nên đáp án là 90, dù dòng thứ 2 vẫn là 100.

```sql
-- Cách 1: DISTINCT + OFFSET, bọc để ra NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC LIMIT 1 OFFSET 1) AS second_highest;
-- Cách 2: DENSE_RANK, dễ mở rộng
SELECT MAX(salary) FROM
  (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk FROM employee) t
WHERE rk = 2;
```

Cách 1 ngắn, đủ cho đúng câu hỏi này. Nếu đề hỏi thêm theo phòng ban, hoặc ai nhận mức lương đó, cách 2 dễ sửa hơn. Muốn mức thứ N thì đổi `OFFSET` thành N − 1, hoặc `rk = N`.

## 2. `ROW_NUMBER` và `RANK` cho kết quả sai khi đồng hạng

Với 100, 100, 90, `ROW_NUMBER` đánh số 1, 2, 3 nên hạng 2 là một người lương 100. `RANK` cho hai người đầu cùng hạng 1 rồi nhảy sang 3, lọc `rk = 2` không ra dòng nào. `DENSE_RANK` đánh 1, 1, 2, không bỏ số, nên hạng 2 đúng là 90.

## 3. Trả một dòng NULL khi chỉ có một mức lương

Nếu cả công ty cùng lương 100, câu `LIMIT 1 OFFSET 1` để trần trả về 0 dòng. Đặt nó làm subquery trong `SELECT` thì tập rỗng thành một giá trị NULL. Ở cách 2, `MAX()` trên tập rỗng cũng ra NULL, đó là lý do có `MAX` dù mọi dòng `rk = 2` đều cùng một mức.

## Câu hỏi nối tiếp

- **Cao thứ 2 của mỗi phòng ban thì sao?** `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- **Cột lương có NULL thì sao?** PostgreSQL xếp NULL lên đầu khi `DESC`, nên NULL chiếm hạng 1. Thêm `WHERE salary IS NOT NULL`.
- **Bẫy:** Quên `DISTINCT` thì `OFFSET 1` chỉ bỏ một dòng 100 và trả về dòng 100 còn lại. Test không có lương trùng sẽ không lộ lỗi.
