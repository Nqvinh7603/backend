---
title: "NULL trong SQL có những bẫy gì? Vì sao NOT IN có thể trả về rỗng?"
level: mid
access: free
order: 140
tags: [null, sql-basics]
posts: [database, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, exists-vs-in-vs-join-subquery, left-join-filter-on-vs-where]
---

## Trả lời ngắn

SQL dùng **logic ba giá trị**: so sánh với NULL cho **UNKNOWN**, không phải TRUE hay FALSE, và `WHERE` chỉ giữ TRUE. Vì vậy `x NOT IN (1, 2, NULL)` **không bao giờ TRUE**: subquery trả về chỉ một NULL là `NOT IN` ra rỗng. Hàm gộp như `AVG`, `SUM`, `COUNT(col)` **bỏ qua NULL**, dễ làm sai số liệu.

## 1. Vì sao `NOT IN` ra rỗng?

```sql
-- Rỗng nếu có đơn nào customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);

-- An toàn
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

`id NOT IN (a, b, NULL)` = `id <> a AND id <> b AND id <> NULL`. Vế cuối UNKNOWN nên cả biểu thức **không thể TRUE**. `NOT EXISTS` không bị vậy, và được chuyển thành anti-join hiệu quả.

## 2. So sánh với NULL đúng cách?

| Muốn | Viết |
|---|---|
| Là NULL | `col IS NULL` (không phải `= NULL`) |
| So sánh coi NULL như giá trị | PostgreSQL `IS DISTINCT FROM`, MySQL `<=>` |
| Lấy cả NULL khi lọc "khác X" | `col <> 'X' OR col IS NULL` |

## 3. Hàm gộp sai thế nào?

- `AVG(score)` với `10, NULL, 6` cho **8** (chia 2), không phải 5,33. NULL nghĩa là 0 điểm thì `AVG(COALESCE(score, 0))`.
- **Phần trăm**: `completed / total * 100` với số nguyên ra 0 (chia nguyên); `total = 0` thì lỗi chia cho 0.

```sql
ROUND(100.0 * completed / NULLIF(total, 0), 1)   -- NULL thay vì lỗi
```

## 4. Còn bẫy nào khác?

- **Sắp xếp**: PostgreSQL xếp NULL **cuối** khi tăng dần, MySQL xếp **đầu**; viết `NULLS LAST` cho rõ.
- **Nối chuỗi**: `NULL || 'abc'` ra NULL ở PostgreSQL; `CONCAT` bỏ qua NULL.

## Tóm tắt

- So sánh với NULL cho UNKNOWN; `WHERE` chỉ giữ TRUE.
- Dùng `NOT EXISTS`, không dùng `NOT IN` với cột có thể NULL.
- `AVG`, `SUM`, `COUNT(col)` bỏ qua NULL.
- `NULLIF` tránh chia cho 0; nhân `100.0` tránh chia nguyên.
- Phòng tốt nhất: `NOT NULL` cho mọi cột không có lý do để rỗng.

## Câu hỏi nối tiếp

- **Unique index cho nhiều NULL không?** Có, vì NULL không bằng NULL.
- **`WHERE col = NULL` trả gì?** Luôn rỗng.
- **Bẫy:** "`NOT IN` và `NOT EXISTS` luôn tương đương." Chỉ khi cột không có NULL.
