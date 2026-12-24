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
  wrong:
    - "`EXISTS` vẫn có thể chạy bằng hash semi-join, và optimizer thường cho hai cách cùng một plan."
    - "`JOIN` dùng index trên `orders.customer_id` bình thường."
    - "Optimizer thường biến `EXISTS` thành semi-join chứ không chạy lại từng dòng. Lý do chọn là ý nghĩa, không phải thời gian."
---

## Trả lời ngắn

Chọn theo **ý nghĩa**: cần cột bảng kia thì `JOIN`; chỉ cần "có tồn tại" thì `EXISTS` (không nhân dòng); "không tồn tại" thì `NOT EXISTS`. Thường chạy **cùng một plan**.

```mermaid
flowchart TD
  Q["Cần gì từ bảng kia?"] -->|"cần cột của nó"| J["JOIN"]
  Q -->|"chỉ cần có"| E["EXISTS / IN<br/>semi-join"]
  Q -->|"cần không có"| N["NOT EXISTS<br/>an toàn với NULL"]
```



**3 ý phải nói:**

1. Cần cột: `JOIN`; kiểm tồn tại: `EXISTS`.
2. Không tồn tại: `NOT EXISTS`, tránh `NOT IN`.
3. Quyết bằng plan, không bằng tin đồn.

## 1. Khi nào dùng cái nào?

Giống điểm danh: muốn biết "lớp có ai đến chưa" thì chỉ cần thấy một người (`EXISTS`), không cần liệt kê từng người (`JOIN`).

| Cần gì | Viết | Lý do |
|---|---|---|
| Lấy cột bảng kia | `JOIN` | cần dữ liệu hai bên |
| Có ít nhất một | `EXISTS` / `IN` | dừng ở dòng khớp đầu, không nhân dòng |
| Không có | `NOT EXISTS` | `NOT IN` sai khi có NULL |

## 2. Vì sao không dùng `JOIN` để kiểm tồn tại?

```sql
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
-- mỗi khách một dòng; JOIN thì khách 5 đơn ra 5 dòng, phải thêm DISTINCT
```

## 3. Vì sao tránh `NOT IN`?

Subquery trả về một giá trị NULL là `NOT IN` **không trả dòng nào**, vì so với NULL luôn ra "không biết". `NOT EXISTS` không bị vậy.

## Câu hỏi nối tiếp

- **Subquery có luôn chậm hơn JOIN?** Không; đó là kinh nghiệm từ MySQL 5.x, giờ planner tự đổi sang semi-join.
- **`IN` với hàng chục nghìn giá trị từ Java?** Dùng `= ANY(?)` với một mảng, hoặc bảng tạm.
- **Bẫy:** "`EXISTS` luôn nhanh hơn `IN`." Thường cùng plan; xem `EXPLAIN` để chắc.
