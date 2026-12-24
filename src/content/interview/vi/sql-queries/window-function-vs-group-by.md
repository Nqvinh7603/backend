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

`GROUP BY` **gộp nhiều dòng thành một** dòng mỗi nhóm. **Window function** tính trên một nhóm dòng liên quan nhưng **giữ nguyên từng dòng**, nên hiện được chi tiết cạnh tổng, thứ hạng, tổng luỹ kế.

```mermaid
flowchart TD
  R["Các dòng đơn hàng"] -->|"GROUP BY khách"| G["1 dòng mỗi khách<br/>mất chi tiết"]
  R -->|"OVER PARTITION BY khách"| W["Giữ mọi dòng<br/>+ tổng, hạng, luỹ kế"]
```


**3 ý phải nói:**

1. `GROUP BY` gộp dòng, window giữ dòng.
2. `RANK` 1,1,3; `DENSE_RANK` 1,1,2.
3. Tổng luỹ kế: ghi rõ `ROWS`.

## 1. Một câu dùng window function?

Giống bảng điểm lớp: mỗi bạn vẫn một dòng, nhưng có thêm cột "điểm trung bình lớp" và "hạng trong lớp".

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                      AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)  AS prev_amount
FROM orders;
```

`PARTITION BY` chia nhóm, `ORDER BY` xếp thứ tự trong nhóm, `LAG` lấy dòng liền trước.

## 2. Ba hàm xếp hạng khác nhau thế nào?

| Hàm | Điểm `[90, 90, 80]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 |
| `RANK` | 1, 1, 3 |
| `DENSE_RANK` | 1, 1, 2 |

## 3. Vì sao tổng luỹ kế ra số lạ?

Có `ORDER BY` mà không ghi khung thì mặc định là `RANGE`: các dòng **cùng giá trị** sắp xếp được cộng một lượt. Hai giao dịch cùng ngày cùng nhận tổng cả ngày. Sửa: `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` và `ORDER BY day, id`.

## Câu hỏi nối tiếp

- **Lọc theo kết quả window function?** Bọc subquery, vì window tính sau `WHERE`.
- **Tăng trưởng so với tháng trước?** `LAG` trên tổng theo tháng.
- **Bẫy:** "Window function thay được `GROUP BY` mọi lúc." Chỉ cần một dòng mỗi nhóm thì `GROUP BY` rẻ hơn.
