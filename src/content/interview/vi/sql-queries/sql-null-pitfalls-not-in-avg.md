---
title: "NULL trong SQL có những bẫy gì? Vì sao NOT IN có thể trả về rỗng?"
level: mid
access: free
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
---

## Trả lời ngắn

SQL dùng **logic ba giá trị**: so sánh với NULL cho **UNKNOWN**, và `WHERE` chỉ giữ TRUE. Vì vậy `x NOT IN (1, 2, NULL)` **không bao giờ TRUE**, còn `AVG`, `SUM`, `COUNT(col)` **bỏ qua NULL**, dễ làm sai số liệu.

```mermaid
flowchart TD
  C["x NOT IN 1, 2, NULL"] --> E["x != NULL<br/>cho UNKNOWN"]
  E --> A["TRUE AND UNKNOWN<br/>= UNKNOWN"]
  A --> W["WHERE chỉ giữ TRUE<br/>kết quả rỗng"]
```

**3 ý phải nói:**

1. So sánh với NULL cho **UNKNOWN**; **`WHERE` chỉ giữ TRUE**, nên kiểm NULL phải dùng `IS NULL`.
2. Dùng **`NOT EXISTS`**, không dùng `NOT IN` với cột có thể NULL.
3. **`AVG`, `SUM`, `COUNT(col)` bỏ qua NULL**; phòng tốt nhất là **`NOT NULL`** cho mọi cột không có lý do để rỗng.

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

## Câu hỏi nối tiếp

- **Unique index cho nhiều NULL không?** Có, vì NULL không bằng NULL.
- **`WHERE col = NULL` trả gì?** Luôn rỗng.
- **Bẫy:** "`NOT IN` và `NOT EXISTS` luôn tương đương." Chỉ khi cột không có NULL.

::::deep[Bảng chân trị của NOT IN, và vì sao lỗi này hay lọt qua test]
| Biểu thức | Kết quả | `WHERE` giữ dòng? |
|---|---|---|
| `5 NOT IN (1, 2)` | TRUE | Có |
| `5 NOT IN (1, 2, NULL)` | UNKNOWN | Không |
| `1 NOT IN (1, NULL)` | FALSE | Không |
| `NULL NOT IN (1, 2)` | UNKNOWN | Không |
| `NULL NOT IN (subquery rỗng)` | **TRUE** | Có |

- Lỗi **lọt qua test** vì dữ liệu test thường không có NULL; tới một ngày production có một dòng `customer_id IS NULL`, báo cáo "khách chưa mua hàng" bỗng trả **0 dòng** mà không báo lỗi.
- `NOT EXISTS` không bị vì nó hỏi "có dòng nào khớp không", một câu chỉ có TRUE hoặc FALSE.
- Nếu buộc giữ `NOT IN`, lọc NULL ngay trong subquery: `NOT IN (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL)`.
- Hiệu năng: khai báo cột `NOT NULL` cũng giúp optimizer. MySQL 8 chỉ đổi `NOT IN` thành antijoin khi hai vế không thể NULL; PostgreSQL 19 bắt đầu làm tương tự, các bản trước luôn chạy `SubPlan`.
::::
