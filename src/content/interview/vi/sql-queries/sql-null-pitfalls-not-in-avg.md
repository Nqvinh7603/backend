---
title: "NULL trong SQL có những bẫy gì? Vì sao NOT IN có thể trả về rỗng?"
level: mid
access: pro
order: 260
subtopic: joins-subqueries
tags: [null, sql-basics]
posts: [database, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, exists-vs-in-vs-join-subquery, left-join-filter-on-vs-where]
quiz:
  question: "`SELECT * FROM t WHERE x NOT IN (1, 2, NULL)` trả về gì?"
  options:
    - "Không dòng nào, vì `x <> NULL` luôn là UNKNOWN"
    - "Mọi dòng có `x` khác 1 và khác 2"
    - "Mọi dòng có `x` khác 1, khác 2 và không NULL"
    - "Báo lỗi, vì danh sách `IN` không được chứa NULL"
  answer: 0
  why: "`NOT IN` tương đương `x <> 1 AND x <> 2 AND x <> NULL`; vế cuối là UNKNOWN nên cả biểu thức không bao giờ TRUE, mà `WHERE` chỉ giữ TRUE. Dùng `NOT EXISTS` để tránh bẫy này."
  wrong:
    - "Đó là kết quả khi danh sách không có NULL. Có NULL thì `x <> NULL` là UNKNOWN, không dòng nào đạt TRUE."
    - "Dòng `x = 3` cũng bị loại: `3 <> NULL` là UNKNOWN nên cả điều kiện không thành TRUE."
    - "NULL trong danh sách `IN` là hợp lệ. Câu lệnh chạy êm và trả về rỗng, nên mới thành bẫy."
---

## Trả lời ngắn

So sánh với NULL cho ra UNKNOWN, mà `WHERE` chỉ giữ TRUE. Vì vậy `x NOT IN (1, 2, NULL)` không bao giờ đúng. `AVG`, `SUM`, `COUNT(col)` thì bỏ qua NULL.

```mermaid
flowchart TD
  C["x NOT IN 1, 2, NULL"] --> E["x != NULL<br/>cho UNKNOWN"]
  E --> A["TRUE AND UNKNOWN<br/>= UNKNOWN"]
  A --> W["WHERE chỉ giữ TRUE<br/>kết quả rỗng"]
```

**3 ý phải nói:**

1. So với NULL ra UNKNOWN.
2. Dùng `NOT EXISTS` thay `NOT IN`.
3. Hàm gộp bỏ qua NULL.

## 1. Một `customer_id` NULL làm `NOT IN` trả về rỗng

Danh sách khách chưa mua hàng đang chạy đúng, tới hôm có một đơn khách vãng lai với `customer_id` NULL thì trống trơn, không báo lỗi gì.

```sql
-- Rỗng nếu có đơn nào customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);
-- An toàn
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

Database hiểu câu đầu là `id <> a AND id <> b AND id <> NULL`. Vế cuối là UNKNOWN, nên cả điều kiện chỉ có thể là FALSE hoặc UNKNOWN. `NOT EXISTS` chỉ hỏi có dòng khớp hay không, đơn có `customer_id` NULL không khớp ai nên không ảnh hưởng.

## 2. `AVG` chia cho số dòng khác NULL

Ba bài kiểm tra có điểm `10, NULL, 6` thì `AVG(score)` ra 8, tức 16 chia 2. Nếu NULL nghĩa là bỏ thi và phải tính 0 điểm, viết `AVG(COALESCE(score, 0))` để ra 5,33.

Cũng có lúc NULL giúp được việc: `100.0 * completed / NULLIF(total, 0)` trả NULL khi `total` bằng 0, thay vì lỗi chia cho 0.

## 3. Cú pháp so sánh có tính tới NULL

| Muốn | Viết |
|---|---|
| Là NULL | `col IS NULL` |
| So bằng, coi hai NULL là bằng nhau | PostgreSQL `IS NOT DISTINCT FROM`, MySQL `<=>` |
| Khác X, lấy cả NULL | `(col <> 'X' OR col IS NULL)` |

## Câu hỏi nối tiếp

- **`WHERE col = NULL` trả gì?** Luôn rỗng, kể cả khi cột có NULL.
- **Phòng từ gốc thế nào?** Đặt `NOT NULL` cho mọi cột không có lý do để trống.
- **Bẫy:** Đổi qua lại `NOT IN` và `NOT EXISTS` mà không xem cột có NULL không. Hai cách chỉ cho cùng kết quả khi cả hai cột đem so đều không NULL.
