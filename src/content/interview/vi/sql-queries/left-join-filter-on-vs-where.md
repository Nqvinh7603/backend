---
title: "Đặt điều kiện ở ON hay WHERE có khác nhau không? Vì sao lọc bảng phải trong WHERE làm hỏng LEFT JOIN?"
level: mid
access: free
order: 240
subtopic: joins-subqueries
tags: [join, outer-join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, join-algorithm-va-partition]
related: [sql-join-types-inner-left-self, count-star-vs-count-column, sql-null-pitfalls-not-in-avg]
quiz:
  question: "`customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'PAID'`. Khách chưa có đơn nào thì sao?"
  options:
    - "Vẫn hiện, các cột của `o` là NULL"
    - "Bị loại, vì `WHERE` chạy sau join và NULL không thoả điều kiện"
    - "Lỗi cú pháp: không được lọc bảng phải của `LEFT JOIN` ở `WHERE`"
    - "Chỉ bị loại trên MySQL; PostgreSQL vẫn giữ lại"
  answer: 1
  why: "Điều kiện bảng phải ở `WHERE` loại các dòng có `o.status` là NULL, biến LEFT JOIN thành inner join. Muốn giữ khách 0 đơn thì đặt `o.status = 'PAID'` vào `ON`."
---

## Trả lời ngắn

Với `INNER JOIN`, kết quả **như nhau**. Với `LEFT JOIN` thì **khác hẳn**: điều kiện ở `ON` chỉ chọn dòng phải nào được ghép, dòng trái **vẫn giữ**; điều kiện ở `WHERE` chạy **sau** join, loại luôn dòng có phần phải là NULL.

| Join + chỗ đặt điều kiện bảng phải | Dòng trái không khớp |
|---|---|
| `INNER JOIN`, ở `ON` hay `WHERE` | Bị loại (như nhau) |
| `LEFT JOIN`, ở `ON` | Giữ lại, cột phải = NULL |
| `LEFT JOIN`, ở `WHERE` | Bị loại: thành `INNER JOIN` |

**3 ý phải nói:**

1. `INNER JOIN`: **`ON` hay `WHERE` cho cùng kết quả**.
2. `LEFT JOIN`: lọc bảng phải ở **`WHERE`** chạy sau join, loại dòng NULL, **biến nó thành inner join**.
3. Quy tắc: điều kiện **bảng phải → `ON`**, **bảng trái → `WHERE`**; đếm bằng `COUNT(o.id)` để khách 0 đơn ra 0.

## 1. Ví dụ sai và đúng?

Yêu cầu: mọi khách hàng kèm số đơn đã thanh toán, **kể cả người 0 đơn**.

```sql
-- SAI: khách chưa có đơn PAID biến mất
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID'
GROUP BY c.id;

-- ĐÚNG: điều kiện của bảng phải nằm trong ON
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
GROUP BY c.id;
```

## 2. Vì sao `WHERE` loại mất dòng?

Khách không có đơn PAID có `o.status IS NULL`. `NULL = 'PAID'` cho **UNKNOWN**, nên `WHERE` bỏ dòng đó. PostgreSQL và MySQL còn nhận ra và **đổi join thành inner**: plan hiện `Hash Join` thay vì `Hash Left Join`.

## 3. Quy tắc nhớ là gì?

- Điều kiện trên **bảng trái** → `WHERE` (lọc tập gốc).
- Điều kiện trên **bảng phải** của outer join → `ON` (lọc cái được ghép).
- **Ngoại lệ cố ý**: `WHERE right.id IS NULL` để làm anti-join.
- Với `INNER JOIN`: quy ước `ON` cho điều kiện nối, `WHERE` cho điều kiện lọc, chỉ để dễ đọc.

## Câu hỏi nối tiếp

- **Với `FULL OUTER JOIN` thì sao?** Điều kiện ở `WHERE` có thể biến nó thành LEFT, RIGHT hay INNER tuỳ phía bị lọc.
- **Sao `COUNT(*)` cho 1 thay vì 0?** Dòng khách vẫn còn sau `LEFT JOIN`; đếm theo cột bảng phải.
- **Bẫy:** "ON và WHERE luôn tương đương, optimizer sẽ lo." Chỉ đúng với INNER JOIN.
