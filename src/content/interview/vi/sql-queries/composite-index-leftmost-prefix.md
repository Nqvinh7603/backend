---
title: "Composite index (a, b, c) phục vụ được những truy vấn nào, và nên xếp thứ tự cột thế nào?"
level: mid
access: free
order: 430
subtopic: indexes
tags: [index, composite-index]
posts: [explain-analyze-postgres-thuc-hanh, database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, covering-index-and-scan-types, sql-top-n-per-group]
---

## Trả lời ngắn

Composite index `(a, b, c)` sắp theo `a`, rồi `b` trong cùng `a`, rồi `c`, như **danh bạ xếp theo họ rồi tên**. Nó phục vụ điều kiện trên **tiền tố trái nhất** (leftmost prefix): `a`, `a + b`, `a + b + c`. Xếp cột: **so sánh bằng (`=`) trước**, cột `ORDER BY` hoặc so sánh khoảng **sau cùng**.

## 1. Index `(a, b, c)` dùng được cho truy vấn nào?

| Truy vấn | Dùng index? |
|---|---|
| `a = 1` | Có |
| `a = 1 AND b = 2` | Có |
| `a = 1 AND c = 3` | Seek theo `a`, còn `c` chỉ để lọc |
| `b = 2` | Không seek thẳng (xem mục 3) |
| `a = 1 ORDER BY b` | Có, bỏ được bước Sort |
| `a > 1 AND b = 2` | Seek theo `a`, `b` chỉ để lọc |

## 2. Vì sao so sánh khoảng phải đặt cuối?

Sau cột so sánh khoảng (`>`, `<`, `BETWEEN`), các cột phía sau **không còn sắp xếp liên tục**, nên chỉ lọc được, không seek được.

```sql
-- Truy vấn
WHERE status = 'PAID' AND created_at > now() - interval '7 days'
ORDER BY created_at;

CREATE INDEX ON orders (status, created_at);   -- đúng: = trước, khoảng sau
-- (created_at, status): status chỉ còn để lọc
```

## 3. Chỉ lọc theo `b` thì sao?

Không seek thẳng được. **Skip scan** nhảy qua từng giá trị `a` rồi seek `b` trong đó:

- Có ở **MySQL 8.0.13+** và **PostgreSQL 18+**.
- Chỉ đáng khi `a` có **ít giá trị khác nhau**.
- PostgreSQL 17 trở về trước chỉ quét toàn bộ index.

## 4. Cột chọn lọc cao có phải luôn đặt trước?

**Không hẳn.** Đó chỉ là quy tắc phụ. Quan trọng hơn là cột nào **luôn có mặt dạng `=`** trong truy vấn. Ví dụ `(tenant_id, created_at)` phục vụ hầu hết truy vấn của hệ thống multi-tenant, dù `tenant_id` không chọn lọc lắm.

## Tóm tắt

- Index `(a, b, c)` sắp theo `a` → `b` → `c`; dùng được cho tiền tố trái nhất.
- Cột `=` trước, cột khoảng hoặc `ORDER BY` sau cùng.
- Sau cột khoảng, các cột sau chỉ còn để lọc.
- Lọc riêng `b`: cần skip scan (MySQL 8.0.13+, PostgreSQL 18+), và chỉ đáng khi `a` ít giá trị.
- Thiết kế index từ truy vấn thật, không từ bảng.

## Câu hỏi nối tiếp

- **Index `(a, b)` có bỏ được Sort cho `WHERE a BETWEEN x AND y ORDER BY b` không?** Không. Trong mỗi giá trị `a` thì `b` có thứ tự, nhưng gộp nhiều `a` lại thì không. Chỉ `a = const` mới bỏ được Sort; nếu `LIMIT` nhỏ, index `(b)` rồi lọc `a` có khi nhanh hơn.
- **`ORDER BY a ASC, b DESC` cần index gì?** `(a, b DESC)`.
- **Nhiều index đơn cột có thay được không?** PostgreSQL ghép được bằng BitmapAnd nhưng kém hơn một index composite tốt.
- **Bẫy:** "Thứ tự điều kiện trong `WHERE` phải khớp thứ tự cột index." Optimizer không quan tâm thứ tự viết, chỉ quan tâm cột nào có mặt.

::::deep[Chọn index từ đâu]
Liệt kê các truy vấn tốn **tổng thời gian** nhiều nhất (`pg_stat_statements` ở PostgreSQL, Performance Schema ở MySQL), rồi thiết kế index cho chúng. Một index composite đúng thường thay được nhiều index đơn cột, vừa nhanh hơn khi đọc vừa nhẹ hơn khi ghi.
::::
