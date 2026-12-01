---
title: "Subquery là gì, có những loại nào? Correlated subquery khác subquery thường thế nào?"
level: junior
access: free
order: 230
subtopic: joins-subqueries
tags: [subquery, correlated-subquery, sql]
posts: [sql-chay-the-nao-va-execution-plan, cte-de-quy-window-function-va-bang-tam]
related: [exists-vs-in-vs-join-subquery, cte-vs-subquery-materialization, window-function-vs-group-by]
quiz:
  question: "Câu ngoài là `SELECT ... FROM emp e`. Subquery nào là correlated subquery?"
  options:
    - "`WHERE salary > (SELECT AVG(salary) FROM emp WHERE active)`"
    - "`WHERE salary > (SELECT AVG(salary) FROM emp x WHERE x.dept = e.dept)`"
    - "`WHERE dept IN (SELECT id FROM dept d WHERE d.region = 'EU')`"
    - "`JOIN (SELECT dept, AVG(salary) a FROM emp GROUP BY dept) t ON ...`"
  answer: 1
  why: "Subquery correlated tham chiếu cột của câu ngoài (`e.dept`), nên về logic chạy lại cho từng dòng ngoài. Các subquery còn lại chỉ dùng bảng của chính nó, chạy độc lập một lần."
---

## Trả lời ngắn

**Subquery** là một câu `SELECT` nằm trong câu SQL khác; theo **hình dạng kết quả** có bốn loại: **scalar**, **row**, **column**, **table**. **Correlated subquery** **tham chiếu cột của câu ngoài**, nên về logic chạy lại cho từng dòng ngoài; subquery thường chạy độc lập.

```mermaid
flowchart TD
  Q["Câu ngoài"] -->|"subquery thường"| I["Chạy một lần<br/>độc lập"]
  Q -->|"correlated"| C["Dùng cột câu ngoài<br/>logic: chạy mỗi dòng"]
  C --> F["Planner thường<br/>làm phẳng thành join"]
```

**3 ý phải nói:**

1. Subquery là **`SELECT` lồng** trong câu khác; bốn loại theo kết quả: **scalar, row, column, table**.
2. **Correlated** dùng cột câu ngoài, về logic **chạy lại theo từng dòng** ngoài.
3. Planner thường **làm phẳng** thành join; thay thế bằng **window function** hoặc **`LATERAL`**.

## 1. Bốn loại trông thế nào?

```sql
SELECT name, (SELECT AVG(salary) FROM employee) AS avg_all FROM employee;       -- scalar
SELECT * FROM employee WHERE (dept_id, role) = (SELECT dept_id, role
                                                FROM employee WHERE id = 1);    -- row
SELECT * FROM employee WHERE dept_id IN (SELECT id FROM dept WHERE name = 'IT'); -- column
SELECT * FROM (SELECT * FROM employee WHERE salary > 1000) AS t;                -- table
```

Subquery trong `FROM` còn gọi là **derived table**; MySQL và PostgreSQL trước bản 16 bắt buộc đặt alias (`AS t`).

## 2. Correlated subquery là gì?

"Nhân viên lương cao hơn trung bình **phòng mình**":

```sql
SELECT e.name, e.salary FROM employee e
WHERE e.salary > (SELECT AVG(salary) FROM employee
                  WHERE dept_id = e.dept_id);          -- e.dept_id lấy từ câu ngoài
```

| Tiêu chí | Subquery thường | Correlated |
|---|---|---|
| Dùng cột câu ngoài | Không | Có |
| Chạy độc lập được | Có | Không |
| Về logic | Tính một lần | Tính lại cho mỗi dòng ngoài |

"Về logic" vì planner hiện đại thường viết lại thành join hoặc semi-join; nó chỉ thật sự chạy lặp khi không làm phẳng được.

## 3. Có cách nào thay thế không?

Bài trên viết bằng **window function** chỉ đọc bảng một lần:

```sql
SELECT name, salary FROM (
  SELECT name, salary, AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg FROM employee
) t WHERE salary > dept_avg;
```

Subquery cần lấy nhiều cột, hoặc "top N" theo từng dòng ngoài, thì dùng `LATERAL` (PostgreSQL, MySQL 8.0.14+).

## Câu hỏi nối tiếp

- **Scalar subquery trả hai dòng thì sao?** Lỗi lúc chạy ("more than one row returned"); thêm điều kiện, `LIMIT 1` hoặc aggregate.
- **Scalar subquery trả không dòng nào?** Ra `NULL`, và so sánh với `NULL` loại dòng đó âm thầm.
- **Correlated subquery trong `SELECT` khi nào chậm?** Khi cột tương quan không có index: mỗi dòng ngoài là một lần quét.
- **Bẫy:** "Correlated subquery luôn chạy N lần." Đó là ý nghĩa logic; plan thật thường là một semi-join.
