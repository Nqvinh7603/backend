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

Cần cột bảng kia thì `JOIN`. Chỉ cần biết có dòng khớp thì dùng `EXISTS` hoặc `IN`, thường cùng plan, không nhân dòng. Tìm dòng không khớp thì `NOT EXISTS`.

```mermaid
flowchart TD
  Q["Cần gì từ bảng kia?"] -->|"cần cột của nó"| J["JOIN"]
  Q -->|"chỉ cần có"| E["EXISTS / IN<br/>semi-join"]
  Q -->|"cần không có"| N["NOT EXISTS<br/>an toàn với NULL"]
```

**3 ý phải nói:**

1. Cần cột: `JOIN`; kiểm tồn tại: `EXISTS`.
2. Không tồn tại: `NOT EXISTS`, tránh `NOT IN`.
3. Muốn biết cách nào nhanh, xem plan.

## 1. `JOIN orders` trả năm dòng cho khách có năm đơn

Phòng marketing xin danh sách khách đã từng mua hàng. Viết `JOIN orders` thì khách có 5 đơn hiện 5 lần. `EXISTS` hỏi đúng điều cần biết:

```sql
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
-- mỗi khách một dòng; JOIN thì khách 5 đơn ra 5 dòng, phải thêm DISTINCT
```

Database gọi phép này là semi-join: gặp một đơn khớp là đủ, không ghép thêm. `IN (SELECT customer_id FROM orders)` cũng cho kết quả như vậy. Cần thêm ngày đặt hay số tiền từng đơn thì mới dùng `JOIN`.

## 2. Correlated subquery thường được đổi thành semi-join

Subquery ở trên nhắc tới `c.id` của câu ngoài, nên trông như phải chạy lại cho từng khách. Optimizer thường đổi nó thành semi-join và vẫn dùng được hash join hay index trên `orders.customer_id`.

Loại dễ chậm là subquery nằm trong `SELECT`, ví dụ đếm số đơn cho từng khách. PostgreSQL chạy nó một lần cho mỗi dòng, nên 10.000 khách là 10.000 lần. Nên `GROUP BY` trước rồi join.

## 3. `NOT IN` trả về rỗng khi subquery có NULL

Chỉ cần một đơn có `customer_id` là NULL, câu tìm khách chưa mua bằng `NOT IN` sẽ không ra dòng nào. So với NULL luôn ra "không biết", nên không khách nào qua được điều kiện. `NOT EXISTS` không gặp lỗi này.

## Câu hỏi nối tiếp

- **Subquery có luôn chậm hơn `JOIN`?** Không. Lời khuyên đó có từ thời MySQL chưa có semi-join, trước bản 5.6.
- **`IN` với hàng chục nghìn giá trị từ Java thì sao?** Trong PostgreSQL dùng `= ANY(?)` với một mảng, hoặc nạp vào bảng tạm.
- **Bẫy:** Đổi hết `IN` thành `EXISTS` để tối ưu thường không nhanh thêm, vì hai câu cùng plan. Chạy `EXPLAIN` trước khi sửa.
