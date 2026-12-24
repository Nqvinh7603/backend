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

So sánh với NULL cho kết quả **không biết** (UNKNOWN), mà `WHERE` chỉ giữ TRUE. Vì vậy `x NOT IN (1, 2, NULL)` **không bao giờ đúng**; `AVG`, `SUM`, `COUNT(col)` **bỏ qua NULL**.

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

## 1. Vì sao `NOT IN` ra rỗng?

Giống hỏi "bạn có khác người lạ kia không?" khi không biết người lạ là ai: câu trả lời là "không biết", không phải "có".

```sql
-- Rỗng nếu có đơn nào customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);
-- An toàn
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

`id NOT IN (a, b, NULL)` nghĩa là `id <> a AND id <> b AND id <> NULL`; vế cuối không biết, nên cả câu **không thể TRUE**.

## 2. Hàm gộp sai thế nào?

- `AVG(score)` với `10, NULL, 6` cho **8** (chia 2), không phải 5,33. Nếu NULL nghĩa là 0 điểm thì dùng `AVG(COALESCE(score, 0))`.
- Chia cho 0: viết `100.0 * completed / NULLIF(total, 0)` để ra NULL thay vì lỗi.

## 3. So sánh với NULL đúng cách?

| Muốn | Viết |
|---|---|
| Là NULL | `col IS NULL` (không phải `= NULL`) |
| Coi NULL như một giá trị | PostgreSQL `IS DISTINCT FROM`, MySQL `<=>` |
| Lấy cả NULL khi lọc "khác X" | `col <> 'X' OR col IS NULL` |

## Câu hỏi nối tiếp

- **`WHERE col = NULL` trả gì?** Luôn rỗng.
- **Phòng từ gốc thế nào?** Đặt `NOT NULL` cho mọi cột không có lý do để rỗng.
- **Bẫy:** "`NOT IN` và `NOT EXISTS` luôn tương đương." Chỉ khi cột không có NULL.
