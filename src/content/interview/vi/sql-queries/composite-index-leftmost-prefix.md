---
title: "Composite index (a, b, c) phục vụ được những truy vấn nào, và nên xếp thứ tự cột thế nào?"
level: mid
access: free
order: 320
tags: [index, composite-index]
posts: [explain-analyze-postgres-thuc-hanh, database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, covering-index-and-scan-types, sql-top-n-per-group]
---

## Trả lời ngắn

Composite index sắp xếp theo `a`, rồi `b` trong cùng `a`, rồi `c` — như danh bạ xếp theo họ rồi tên. Nó phục vụ các điều kiện trên tiền tố trái nhất: `a`, `a + b`, `a + b + c`; `WHERE b = ?` đơn lẻ thường không seek được. Quy tắc xếp cột: cột so sánh bằng (`=`) trước, cột dùng cho `ORDER BY` hoặc so sánh khoảng sau cùng.

## Giải thích sâu

| Truy vấn | Dùng index `(a, b, c)`? |
|---|---|
| `a = 1` | Có |
| `a = 1 AND b = 2` | Có |
| `a = 1 AND c = 3` | Seek theo `a`, lọc `c` trên các entry (không seek theo `c`) |
| `b = 2` | Không seek thẳng. Skip scan (MySQL 8.0.13+, PostgreSQL 18+) nhảy qua từng giá trị `a`, chỉ đáng khi `a` ít giá trị; PostgreSQL 17 trở về trước chỉ quét toàn index |
| `a = 1 ORDER BY b` | Có, bỏ được Sort |
| `a > 1 AND b = 2` | Seek theo `a`, `b` chỉ để lọc |

**Range "cắt đứt" index:** sau cột so sánh khoảng, các cột phía sau không còn được sắp xếp liên tục. Vì vậy với `WHERE status = ? AND created_at > ? ORDER BY created_at`, chọn `(status, created_at)` chứ không phải `(created_at, status)`.

**Câu hỏi bẫy:** index `(a, b)` có giúp `WHERE a BETWEEN x AND y ORDER BY b` bỏ Sort không? **Không** — trong mỗi giá trị `a` thì `b` có thứ tự, nhưng gộp nhiều giá trị `a` lại thì `b` không còn có thứ tự toàn cục. Chỉ khi `a = const` mới bỏ được Sort. Nếu `LIMIT` nhỏ, index `(b)` lọc `a` có khi tốt hơn.

**Độ chọn lọc:** "cột chọn lọc cao đặt trước" chỉ là quy tắc phụ; quan trọng hơn là cột nào luôn có mặt dạng `=` trong truy vấn. Một index `(tenant_id, created_at)` phục vụ hầu hết truy vấn multi-tenant.

## Mẹo trả lời / Câu hỏi nối tiếp

- Thiết kế index từ truy vấn thật, không từ bảng: liệt kê top query theo tổng thời gian.
- Một index composite tốt thay được nhiều index đơn cột; PostgreSQL BitmapAnd ghép index đơn nhưng kém hơn.
- `ORDER BY a ASC, b DESC` cần index `(a, b DESC)`.
- **Hiểu lầm thường gặp:** "thứ tự điều kiện trong `WHERE` phải khớp thứ tự cột index" — optimizer không quan tâm thứ tự viết, chỉ quan tâm cột nào có mặt.
