---
title: "Window function khác GROUP BY thế nào? ROW_NUMBER, RANK, DENSE_RANK khác nhau ra sao?"
level: junior
access: pro
order: 310
subtopic: window-cte-classics
tags: [window-function, aggregation]
posts: [cte-de-quy-window-function-va-bang-tam, bai-tap-sql-join-group-by]
related: [sql-top-n-per-group, sql-second-highest-salary]
quiz:
  question: "Điểm: 90, 90, 80 (sắp giảm dần). `RANK()` và `DENSE_RANK()` lần lượt cho dãy nào?"
  options:
    - "`RANK`: 1, 1, 3; `DENSE_RANK`: 1, 1, 2"
    - "`RANK`: 1, 1, 2; `DENSE_RANK`: 1, 1, 3"
    - "`RANK`: 1, 2, 3; `DENSE_RANK`: 1, 1, 2"
    - "Cả hai đều cho 1, 1, 2"
  answer: 0
  why: "`RANK` cho đồng hạng cùng số rồi nhảy qua (1, 1, 3); `DENSE_RANK` không nhảy (1, 1, 2). Dãy 1, 2, 3 bất kể đồng hạng là của `ROW_NUMBER`."
  wrong:
    - "Bị đảo: `RANK` mới là hàm nhảy số sau đồng hạng (1, 1, 3), còn `DENSE_RANK` đánh số liền (1, 1, 2)."
    - "Dãy 1, 2, 3 là của `ROW_NUMBER`. `RANK` cho hai điểm 90 cùng hạng 1."
    - "`RANK` nhảy số sau đồng hạng: đã có hai dòng hạng 1 thì dòng kế là hạng 3, không phải 2."
---

## Trả lời ngắn

`GROUP BY` gộp các dòng cùng nhóm thành một dòng. Window function cũng tính trên một nhóm dòng nhưng giữ nguyên từng dòng, nên hiện được chi tiết cạnh tổng, thứ hạng, tổng luỹ kế.

```mermaid
flowchart TD
  R["Các dòng đơn hàng"] -->|"GROUP BY khách"| G["1 dòng mỗi khách<br/>mất chi tiết"]
  R -->|"OVER PARTITION BY khách"| W["Giữ mọi dòng<br/>+ tổng, hạng, luỹ kế"]
```

**3 ý phải nói:**

1. `GROUP BY` gộp dòng, window giữ dòng.
2. `RANK` 1,1,3; `DENSE_RANK` 1,1,2.
3. Tổng luỹ kế: ghi rõ `ROWS`.

## 1. Window function thêm cột tính toán vào từng đơn hàng

Khách 7 có hai đơn, đơn đầu 300 và đơn sau 200. `GROUP BY customer_id` trả một dòng với tổng 500. Câu dưới đây vẫn trả hai dòng:

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                      AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)  AS prev_amount
FROM orders;
```

Cả hai dòng đều có `customer_total` là 500. Đơn 300 có `rn` bằng 1, đơn 200 có `rn` bằng 2. `LAG` lấy đơn liền trước theo thời gian, nên đơn 200 nhận 300, đơn đầu nhận `NULL`.

## 2. `ROW_NUMBER`, `RANK`, `DENSE_RANK` xử lý đồng hạng khác nhau

Với điểm 90, 90, 80, `ROW_NUMBER` đánh 1, 2, 3 dù hai người bằng điểm. `RANK` cho 1, 1, 3, bỏ qua hạng nhì. `DENSE_RANK` cho 1, 1, 2, không bỏ số nào.

Cần đúng một dòng mỗi nhóm thì dùng `ROW_NUMBER`. Tìm mức lương cao thứ hai thì dùng `DENSE_RANK`, vì `RANK` có thể không có hạng 2.

## 3. Tổng luỹ kế cần ghi rõ `ROWS`

Hai giao dịch 100 và 200 cùng một ngày, chạy `SUM(amount) OVER (ORDER BY day)` thì cả hai dòng đều ra 300. Khung mặc định là `RANGE`, cộng một lượt mọi dòng có cùng giá trị sắp xếp. Muốn ra 100 rồi 300, viết `ORDER BY day, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.

## Câu hỏi nối tiếp

- **Lọc theo kết quả window function thế nào?** Bọc trong subquery rồi lọc bên ngoài, vì window function tính sau `WHERE`.
- **Tính tăng trưởng so với tháng trước?** Gom doanh thu từng tháng, rồi dùng `LAG` trên các tổng đó.
- **Bẫy:** Dùng `SUM() OVER` rồi thêm `DISTINCT` để còn một dòng mỗi khách là làm thừa việc. `GROUP BY` ra cùng kết quả và rẻ hơn.
