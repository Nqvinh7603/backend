---
title: "Window function khác GROUP BY thế nào? ROW_NUMBER, RANK, DENSE_RANK khác nhau ra sao?"
level: junior
access: free
order: 200
tags: [window-function, aggregation]
posts: [cte-de-quy-window-function-va-bang-tam, bai-tap-sql-join-group-by]
related: [sql-top-n-per-group, sql-second-highest-salary, sql-gaps-and-islands]
---

## Trả lời ngắn

`GROUP BY` gộp nhiều dòng thành một dòng mỗi nhóm; window function tính toán trên một "cửa sổ" các dòng liên quan nhưng *giữ nguyên* từng dòng. Nhờ vậy có thể hiển thị chi tiết đơn hàng cạnh tổng của khách, thứ hạng, tổng luỹ kế. `ROW_NUMBER` đánh số liên tục không trùng, `RANK` cho đồng hạng và nhảy số (1,1,3), `DENSE_RANK` cho đồng hạng không nhảy (1,1,2).

## Giải thích sâu

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                  AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       SUM(amount)  OVER (ORDER BY created_at
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)    AS prev_amount
FROM orders;
```

Một window gồm: `PARTITION BY` (chia nhóm), `ORDER BY` (thứ tự trong nhóm), và **frame** (dòng nào được tính).

**Bẫy frame — tổng luỹ kế ra số lạ:** khi có `ORDER BY` mà không ghi frame, mặc định là `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. `RANGE` coi các dòng có *cùng giá trị* `ORDER BY` là "ngang hàng" và cộng hết vào. Hai giao dịch cùng ngày sẽ cùng nhận tổng của cả ngày thay vì tăng dần. Sửa: ghi rõ `ROWS BETWEEN ...` và thêm cột phân định (`ORDER BY day, id`).

| Hàm | `[100, 100, 90]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 |
| `RANK` | 1, 1, 3 |
| `DENSE_RANK` | 1, 1, 2 |

Hàm hữu ích khác: `LAG/LEAD` (so với dòng trước/sau), `FIRST_VALUE`, `NTILE`, `PERCENT_RANK`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Window function chạy sau `WHERE`/`GROUP BY`, nên muốn lọc theo kết quả phải bọc subquery/CTE.
- Hỏi tiếp: "Tính tăng trưởng so với tháng trước?" → `LAG` trên tổng theo tháng.
- Biết bẫy `RANGE` mặc định là điểm cộng rõ rệt.
- **Hiểu lầm thường gặp:** window function thay được `GROUP BY` mọi lúc — nếu chỉ cần một dòng mỗi nhóm, `GROUP BY` rẻ hơn.
