---
title: "Lọc theo bảng khác nên dùng EXISTS, IN hay JOIN? Correlated subquery có luôn chậm không?"
level: mid
access: pro
order: 270
subtopic: joins-subqueries
tags: [subquery, join, performance]
posts: [join-algorithm-va-partition, cte-de-quy-window-function-va-bang-tam]
related: [sql-null-pitfalls-not-in-avg, cte-vs-subquery-materialization, join-algorithms-nested-loop-hash-merge]
quiz:
  question: "Cần lấy các khách đã từng đặt hàng, mỗi khách một dòng. Vì sao `EXISTS` hợp hơn `JOIN orders`?"
  options:
    - "`EXISTS` luôn nhanh hơn `JOIN` vì không bao giờ dùng hash join"
    - "`JOIN` không dùng được index trên `orders.customer_id`"
    - "`EXISTS` chạy lại subquery cho từng dòng nên thời gian dễ đoán hơn"
    - "`EXISTS` là semi-join: không nhân dòng, khỏi phải thêm `DISTINCT`"
  answer: 3
  why: "Khách có 5 đơn sẽ ra 5 dòng với `JOIN`, phải thêm `DISTINCT`; semi-join chỉ hỏi có tồn tại hay không. Về tốc độ, optimizer hiện đại thường cho cùng plan, nên lý do chọn là ý nghĩa chứ không phải tin đồn nhanh hơn."
---

## Trả lời ngắn

Chọn theo **ý nghĩa** trước: cần cột bảng kia thì `JOIN`; chỉ cần "có tồn tại" thì `EXISTS`/`IN` (**semi-join**, không nhân dòng); "không tồn tại" thì `NOT EXISTS` (an toàn với NULL). PostgreSQL và MySQL 8 thường viết lại thành **cùng một plan**.

```mermaid
flowchart TD
  Q["Cần gì từ bảng kia?"] -->|"cần cột của nó"| J["JOIN"]
  Q -->|"chỉ cần có"| E["EXISTS / IN<br/>semi-join"]
  Q -->|"cần không có"| N["NOT EXISTS<br/>an toàn với NULL"]
```

**3 ý phải nói:**

1. Cần cột thì **`JOIN`**; kiểm tồn tại thì **`EXISTS`/`IN`**: semi-join không nhân dòng, không cần `DISTINCT`.
2. Kiểm không tồn tại dùng **`NOT EXISTS`**, vì `NOT IN` gặp NULL trong subquery là không trả dòng nào.
3. Optimizer hiện đại thường cho **cùng plan**; quyết định bằng plan (**`SubPlan` vs `Semi Join`**), không bằng tin đồn.

## 1. Khi nào dùng cái nào?

| Cần gì | Viết | Lý do |
|---|---|---|
| Lấy cột của bảng kia | `JOIN` | Cần dữ liệu hai bên |
| Kiểm "có ít nhất một" | `EXISTS` / `IN` | Dừng ở dòng khớp đầu, không nhân dòng |
| Kiểm "không có" | `NOT EXISTS` | `NOT IN` sai khi có NULL |

## 2. Vì sao không dùng `JOIN` để kiểm tồn tại?

```sql
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o
              WHERE o.customer_id = c.id AND o.created_at >= '2024-01-01');
-- Mỗi khách xuất hiện một lần
```

Viết bằng `JOIN` thì mỗi khách lặp lại **một lần cho mỗi đơn**, phải thêm `DISTINCT`: tốn sort/hash và dễ che lỗi.

## 3. Correlated subquery có chậm không?

Về ý nghĩa là "chạy lại cho mỗi dòng ngoài", nhưng planner thường đổi `EXISTS`/`IN` thành semi-join. Nó **thật sự chậm** khi:

- Là **subquery vô hướng trong `SELECT`** mà cột tương quan không có index.
- Chạy trên **MySQL 5.x** với `IN (subquery)`: nguồn gốc lời khuyên cũ "luôn đổi IN thành JOIN".
- Có **aggregate hoặc `LIMIT`** bên trong làm planner không làm phẳng được.

## 4. Quyết định viết lại thế nào?

Đọc `EXPLAIN ANALYZE`:

- Thấy `SubPlan` với `loops` = số dòng ngoài, mỗi lần quét nhiều: viết lại thành join với tập đã gộp, `LATERAL` có index, hoặc window function.
- Thấy `Hash Semi Join` / `Nested Loop Semi Join`: cứ giữ cho dễ đọc.

## Câu hỏi nối tiếp

- **`IN` với hàng chục nghìn hằng số từ Java thì sao?** Dùng `= ANY(?)` với một array, hoặc bảng tạm.
- **Anti-join nào nhanh nhất?** `NOT EXISTS` và `LEFT JOIN ... IS NULL` thường cùng plan; tránh `NOT IN`.
- **Subquery có những loại nào?** Scalar, row, column, table; correlated hay không là chuyện khác: xem câu về các loại subquery.
- **Bẫy:** "Subquery luôn chậm hơn JOIN." Đó là kinh nghiệm từ MySQL đời cũ.

::::deep[Bên trong: semi-join và anti-join được thực thi thế nào]
**EXISTS** về ngữ nghĩa dừng ngay khi thấy **một dòng khớp**; nội dung `SELECT` bên trong bị bỏ qua (`SELECT 1`, `SELECT *` như nhau). **IN (subquery)** so giá trị với **tập kết quả** của subquery. Với cột không NULL, hai cách cho cùng kết quả, nên optimizer được phép chọn cùng một chiến lược.

- **PostgreSQL**: `EXISTS`/`IN` thành **Semi Join** (Hash, Nested Loop hoặc Merge), `NOT EXISTS` thành **Anti Join**. Đến bản 18, `NOT IN` **không** được đổi thành anti-join vì ngữ nghĩa NULL (bản 19 bắt đầu đổi khi chứng minh được cả hai vế không thể NULL, ví dụ cột `NOT NULL`); plan là `SubPlan`, chạy nhanh khi được băm (`hashed SubPlan`, tập con vừa `work_mem`), còn không thì quét subquery cho **từng dòng ngoài**.
- **MySQL 8**: semi-join chọn theo chi phí giữa **table pullout, FirstMatch, LooseScan, Materialization, Duplicate Weedout**; `NOT IN`/`NOT EXISTS` được đổi thành **antijoin**, nhưng với `NOT IN` chỉ khi cột hai bên không thể NULL. Subquery có `UNION`, `GROUP BY`/aggregate hay `LIMIT` thì không làm phẳng được.

Hệ quả thực tế: `IN` nhanh khi subquery trả tập **nhỏ** và cột ngoài có index; `EXISTS` nhanh khi bảng trong có **index trên cột tương quan**; còn lại để optimizer chọn và kiểm bằng plan.
::::

::::deep[Khi nào subquery là lựa chọn tốt hơn JOIN]
- **Gộp trước rồi mới join** để tránh fan-out làm sai `SUM`:

```sql
SELECT c.id, c.name, o.total
FROM customer c
JOIN (SELECT customer_id, SUM(amount) AS total FROM orders GROUP BY customer_id) o
  ON o.customer_id = c.id;          -- join 1–1 sau khi gộp, không nhân dòng
```

- **Top-N cho từng dòng ngoài**: `LATERAL (SELECT ... ORDER BY created_at DESC LIMIT 3)` với index `(customer_id, created_at)`.
- **Chỉ cần kiểm tồn tại**: `EXISTS` thay `JOIN` + `DISTINCT`.
- **So với một giá trị tổng hợp**: `WHERE salary > (SELECT AVG(salary) FROM employee)`.

Ngược lại, cần **cột từ nhiều bảng** trong kết quả thì `JOIN` vẫn rõ ràng nhất. Quy tắc: viết theo ý nghĩa cho dễ đọc, rồi để plan quyết định có cần viết lại không.
::::
