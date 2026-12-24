---
title: "Đặt điều kiện ở ON hay WHERE có khác nhau không? Vì sao lọc bảng phải trong WHERE làm hỏng LEFT JOIN?"
level: mid
access: pro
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
  wrong:
    - "`LEFT JOIN` có giữ họ với cột NULL, nhưng sau đó `WHERE o.status = 'PAID'` gặp NULL nên loại họ đi."
    - "Câu này hợp lệ và chạy bình thường. Chỉ là kết quả giống hệt inner join."
    - "Đây là hành vi chuẩn của SQL, MySQL và PostgreSQL cho kết quả như nhau."
---

## Trả lời ngắn

Với `INNER JOIN`, đặt điều kiện ở `ON` hay `WHERE` **như nhau**. Với `LEFT JOIN` thì **khác hẳn**: `WHERE` chạy **sau** join, loại luôn dòng bên phải bị NULL.

| Join + chỗ đặt điều kiện bảng phải | Dòng trái không khớp |
|---|---|
| `INNER JOIN`, ở `ON` hay `WHERE` | Bị loại (như nhau) |
| `LEFT JOIN`, ở `ON` | Giữ lại, cột phải = NULL |
| `LEFT JOIN`, ở `WHERE` | Bị loại: thành `INNER JOIN` |

**3 ý phải nói:**

1. INNER: `ON` hay `WHERE` như nhau.
2. LEFT: lọc bảng phải ở `WHERE` thành inner.
3. Bảng phải → `ON`, bảng trái → `WHERE`.

## 1. Ví dụ sai và đúng?

Giống danh sách học sinh kèm điểm thi: lọc "điểm môn Toán" trong lúc ghép thì bạn chưa thi vẫn còn tên; lọc sau khi ghép thì bạn chưa thi biến mất.

```sql
-- SAI: khách chưa có đơn PAID biến mất
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID' GROUP BY c.id;
-- ĐÚNG: điều kiện bảng phải nằm trong ON
... LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID' ...
```

## 2. Vì sao `WHERE` loại mất dòng?

Khách chưa có đơn PAID có `o.status` là NULL. `NULL = 'PAID'` ra **không biết** (UNKNOWN), nên `WHERE` bỏ dòng đó; database còn đổi luôn thành inner join.

## Câu hỏi nối tiếp

- **Khi nào cố ý đặt ở `WHERE`?** `WHERE o.id IS NULL` để tìm khách **chưa có** đơn nào.
- **Sao `COUNT(*)` ra 1 thay vì 0?** Dòng khách vẫn còn sau `LEFT JOIN`; đếm theo cột bảng phải như `COUNT(o.id)`.
- **Bẫy:** "`ON` và `WHERE` luôn tương đương, optimizer sẽ lo." Chỉ đúng với `INNER JOIN`.
