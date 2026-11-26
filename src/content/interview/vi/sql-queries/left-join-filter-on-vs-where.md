---
title: "Đặt điều kiện ở ON hay WHERE có khác nhau không? Vì sao lọc bảng phải trong WHERE làm hỏng LEFT JOIN?"
level: mid
access: free
order: 120
tags: [join, outer-join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, join-algorithm-va-partition]
related: [sql-join-types-inner-left-self, count-star-vs-count-column, sql-null-pitfalls-not-in-avg]
---

## Trả lời ngắn

Với `INNER JOIN` thì không khác về kết quả. Với `LEFT JOIN` thì khác hẳn: điều kiện ở `ON` quyết định dòng bảng phải nào được ghép, dòng trái vẫn giữ nguyên; điều kiện ở `WHERE` chạy sau khi join, loại cả những dòng mà phần bên phải là NULL, nên `LEFT JOIN` thực chất thành `INNER JOIN`.

## Giải thích sâu

Yêu cầu: "mọi khách hàng kèm số đơn đã thanh toán, kể cả người có 0 đơn".

```sql
-- SAI: khách chưa có đơn PAID biến mất
SELECT c.id, COUNT(o.id)
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID'
GROUP BY c.id;

-- ĐÚNG: điều kiện của bảng phải nằm trong ON
SELECT c.id, COUNT(o.id)
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
GROUP BY c.id;
```

Ở câu sai, khách không có đơn PAID sẽ có `o.status IS NULL`; `NULL = 'PAID'` là UNKNOWN nên `WHERE` loại dòng đó. Optimizer của PostgreSQL và MySQL thậm chí nhận ra điều này và chuyển join thành inner (thấy trong `EXPLAIN`).

Quy tắc nhớ:

- Điều kiện trên **bảng trái** → `WHERE` (lọc tập gốc).
- Điều kiện trên **bảng phải** của outer join → `ON` (lọc cái được ghép).
- Ngoại lệ cố ý: `WHERE right.id IS NULL` để làm anti-join.

Với `INNER JOIN`, đặt ở `ON` hay `WHERE` là chuyện dễ đọc; quy ước phổ biến là `ON` cho điều kiện nối, `WHERE` cho điều kiện lọc.

## Mẹo trả lời / Câu hỏi nối tiếp

- Kết hợp với `COUNT(o.id)` thay vì `COUNT(*)` để khách 0 đơn ra 0 chứ không phải 1.
- Hỏi tiếp: "Với `FULL OUTER JOIN` thì sao?" → điều kiện ở `WHERE` có thể biến nó thành LEFT/RIGHT/INNER tuỳ phía.
- Đọc `EXPLAIN` thấy `Hash Join` thay vì `Hash Left Join` là dấu hiệu join đã bị biến thành inner.
- **Hiểu lầm thường gặp:** "ON và WHERE luôn tương đương, optimizer sẽ lo" — chỉ đúng với INNER JOIN.
