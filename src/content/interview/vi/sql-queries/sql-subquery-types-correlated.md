---
title: "Subquery là gì, có những loại nào? Correlated subquery khác subquery thường thế nào?"
level: junior
access: pro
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
  wrong:
    - "Subquery này chỉ dùng cột của chính `emp` bên trong (`active`), không tham chiếu `e`, nên chạy một lần."
    - "Subquery chỉ tham chiếu `d` của chính nó. Danh sách id được tính một lần rồi dùng cho mọi dòng ngoài."
    - "Đây là derived table trong `FROM`: tính độc lập một lần rồi mới join, bên trong không nhắc tới `e`."
---

## Trả lời ngắn

Subquery là câu `SELECT` nằm trong câu khác. Correlated subquery dùng cột của câu ngoài, nên về logic chạy lại cho từng dòng ngoài. Subquery thường chạy độc lập một lần.

```mermaid
flowchart TD
  Q["Câu ngoài"] -->|"subquery thường"| I["Chạy một lần<br/>độc lập"]
  Q -->|"correlated"| C["Dùng cột câu ngoài<br/>logic: chạy mỗi dòng"]
  C --> F["Planner thường<br/>làm phẳng thành join"]
```

**3 ý phải nói:**

1. Bốn loại: scalar, row, column, table.
2. Correlated dùng cột câu ngoài.
3. `EXISTS`, `IN` thường được đổi thành join.

## 1. Bốn loại subquery: scalar, row, column, table

Tên gọi đi theo hình dạng kết quả mà phần trong ngoặc trả về, và hình dạng đó quyết định nó đứng được ở đâu trong câu:

```sql
SELECT name, (SELECT AVG(salary) FROM employee) AS avg_all FROM employee;        -- scalar: 1 giá trị
SELECT * FROM employee WHERE (dept_id, role) =
  (SELECT dept_id, role FROM employee WHERE id = 1);                             -- row: 1 dòng
SELECT * FROM employee WHERE dept_id IN (SELECT id FROM dept WHERE name = 'IT'); -- column: 1 cột
SELECT * FROM (SELECT * FROM employee WHERE salary > 1000) AS t;                 -- table
```

## 2. Correlated subquery tính lương trung bình theo phòng của từng người

```sql
SELECT e.name, e.salary FROM employee e
WHERE e.salary > (SELECT AVG(salary) FROM employee
                  WHERE dept_id = e.dept_id);   -- e.dept_id lấy từ câu ngoài
```

Tách phần trong ngoặc ra chạy riêng thì lỗi, vì không có `e`. Đó là cách nhận ra subquery correlated.

Database có lặp thật hay không còn tuỳ câu. PostgreSQL thường đổi `EXISTS` và `IN` thành semi join, chỉ đọc mỗi bảng một lượt. Với phép so `AVG` như trên, nó giữ nguyên subquery và chạy lại cho từng nhân viên, trong `EXPLAIN` hiện là `SubPlan`. Oracle và SQL Server có thể tự viết lại câu này thành join.

## 3. Thay bằng window function để đọc bảng một lần

```sql
SELECT name, salary FROM (
  SELECT name, salary, AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg FROM employee
) t WHERE salary > dept_avg;
```

Trung bình của mỗi phòng được tính một lần rồi gắn vào từng dòng. Bảng lớn trên PostgreSQL thì nên viết cách này. Bảng nhỏ thì cách nào dễ đọc hơn cũng được.

## Câu hỏi nối tiếp

- **Scalar subquery trả hai dòng thì sao?** Lỗi lúc chạy. Thêm điều kiện cho còn một dòng, hoặc dùng hàm gộp.
- **Scalar subquery không trả dòng nào?** Ra NULL, và phép so với NULL loại dòng ngoài mà không báo gì.
- **Bẫy:** Đoán số lần chạy chỉ từ cách viết câu SQL. Có câu được đổi thành join, có câu lặp thật, phải xem `loops` trong `EXPLAIN ANALYZE`.
