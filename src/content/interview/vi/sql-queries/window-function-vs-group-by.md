---
title: "Window function khác GROUP BY thế nào? ROW_NUMBER, RANK, DENSE_RANK khác nhau ra sao?"
level: junior
access: free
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
---

## Trả lời ngắn

`GROUP BY` **gộp nhiều dòng thành một** dòng mỗi nhóm. **Window function** tính trên một "cửa sổ" các dòng liên quan nhưng **giữ nguyên từng dòng**, nên hiện được chi tiết đơn cạnh tổng của khách, thứ hạng, tổng luỹ kế.

```mermaid
flowchart TD
  R["Các dòng đơn hàng"] -->|"GROUP BY khách"| G["1 dòng mỗi khách<br/>mất chi tiết"]
  R -->|"OVER PARTITION BY khách"| W["Giữ mọi dòng<br/>+ tổng, hạng, luỹ kế"]
```

**3 ý phải nói:**

1. **`GROUP BY` gộp dòng**; **window function giữ dòng**.
2. Window = **`PARTITION BY` + `ORDER BY` + frame**; `ROW_NUMBER` 1,2,3; `RANK` 1,1,3; `DENSE_RANK` 1,1,2.
3. Tổng luỹ kế ra số lạ vì frame mặc định là `RANGE`: ghi rõ **`ROWS`** và thêm **cột phân định**.

## 1. Một câu dùng nhiều window function?

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                      AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       SUM(amount)  OVER (ORDER BY created_at, id
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)    AS prev_amount
FROM orders;
```

Một window gồm:

- **`PARTITION BY`**: chia nhóm.
- **`ORDER BY`**: thứ tự trong nhóm.
- **Frame** (khung): những dòng nào được tính.

## 2. Ba hàm xếp hạng khác nhau thế nào?

| Hàm | `[100, 100, 90]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 |
| `RANK` | 1, 1, 3 |
| `DENSE_RANK` | 1, 1, 2 |

## 3. Vì sao tổng luỹ kế ra số lạ?

Có `ORDER BY` mà **không ghi frame** thì mặc định là `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. `RANGE` coi các dòng **cùng giá trị** `ORDER BY` là ngang hàng và cộng hết vào.

Hai giao dịch cùng ngày sẽ **cùng nhận tổng của cả ngày** thay vì tăng dần. Sửa: ghi rõ **`ROWS BETWEEN ...`** và thêm cột phân định (`ORDER BY day, id`).

## 4. Còn hàm nào hay dùng?

- **`LAG` / `LEAD`**: so với dòng trước/sau.
- **`FIRST_VALUE`**, **`NTILE`**, **`PERCENT_RANK`**.

## Câu hỏi nối tiếp

- **Lọc theo kết quả window function?** Bọc subquery/CTE, vì window tính sau `WHERE`/`GROUP BY`.
- **Tăng trưởng so với tháng trước?** `LAG` trên tổng theo tháng.
- **Bẫy:** "Window function thay được `GROUP BY` mọi lúc." Chỉ cần một dòng mỗi nhóm thì `GROUP BY` rẻ hơn.
