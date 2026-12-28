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

Với `INNER JOIN`, đặt điều kiện ở `ON` hay `WHERE` cho cùng kết quả. Với `LEFT JOIN`, `WHERE` chạy sau join nên loại cả dòng có cột bên phải là NULL.

| Join + chỗ đặt điều kiện bảng phải | Dòng trái không khớp |
|---|---|
| `INNER JOIN`, ở `ON` hay `WHERE` | Bị loại (như nhau) |
| `LEFT JOIN`, ở `ON` | Giữ lại, cột phải = NULL |
| `LEFT JOIN`, ở `WHERE` | Bị loại: thành `INNER JOIN` |

**3 ý phải nói:**

1. INNER: `ON` hay `WHERE` như nhau.
2. LEFT: lọc bảng phải ở `WHERE` thành inner.
3. Bảng phải ở `ON`, bảng trái ở `WHERE`.

## 1. Lọc ở `WHERE` làm mất khách chưa có đơn PAID

Cửa hàng có ba khách: hai người đã có đơn `PAID`, một người chưa mua gì. Báo cáo đếm đơn `PAID` theo khách phải ra ba dòng, người chưa mua nhận số 0. Câu đầu tiên chỉ trả hai dòng:

```sql
-- SAI: khách chưa có đơn PAID biến mất
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID' GROUP BY c.id;
-- ĐÚNG: điều kiện bảng phải nằm trong ON
... LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID' ...
```

Câu thứ hai lọc ngay lúc ghép, nên khách không có đơn khớp vẫn được giữ và `COUNT(o.id)` ra 0.

## 2. `NULL = 'PAID'` ra UNKNOWN nên dòng bị loại

Sau `LEFT JOIN`, khách chưa mua vẫn còn trong kết quả với `o.status` là NULL. Tới bước `WHERE`, phép so `NULL = 'PAID'` ra UNKNOWN, mà `WHERE` chỉ giữ dòng ra TRUE. Optimizer còn đổi luôn câu lệnh thành inner join.

## 3. Điều kiện của bảng trái vẫn đặt ở `WHERE`

Chỉ muốn khách ở Huế thì viết `WHERE c.city = 'Huế'`. Đưa vào `ON` thì khách nơi khác vẫn hiện ra với 0 đơn, vì `LEFT JOIN` giữ mọi dòng của bảng trái.

## Câu hỏi nối tiếp

- **Khi nào cố ý lọc bảng phải ở `WHERE`?** Khi tìm khách chưa có đơn nào: `WHERE o.id IS NULL`.
- **Sao `COUNT(*)` ra 1 thay vì 0?** Dòng khách vẫn còn sau `LEFT JOIN`; đếm theo cột bảng phải như `COUNT(o.id)`.
- **Bẫy:** Optimizer chỉ coi `ON` và `WHERE` như nhau với `INNER JOIN`. Với `LEFT JOIN`, chuyển một điều kiện sang `WHERE` làm báo cáo thiếu khách mà không báo lỗi.
