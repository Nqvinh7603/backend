---
title: "Composite index (a, b, c) phục vụ được những truy vấn nào, và nên xếp thứ tự cột thế nào?"
level: mid
access: pro
order: 430
subtopic: indexes
tags: [index, composite-index]
posts: [explain-analyze-postgres-thuc-hanh, database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, covering-index-and-scan-types, sql-top-n-per-group]
quiz:
  question: "Có index `(a, b, c)`. Câu `WHERE a = 1 AND b > 10 AND c = 5` dùng index thế nào?"
  options:
    - "Seek trên cả `a`, `b`, `c`, vì cả ba cột đều có trong `WHERE`"
    - "Seek theo `a` và khoảng `b`; `c` chỉ còn dùng để lọc các entry đã quét"
    - "Không dùng được index, vì có điều kiện khoảng trên `b`"
    - "Chỉ dùng được cột `a`; `b` và `c` phải lọc sau khi đọc bảng"
  answer: 1
  why: "Index sắp theo `a` rồi `b` rồi `c`; trong khoảng `b > 10` các entry không còn xếp theo `c`, nên `c` chỉ để lọc. Điều kiện khoảng không làm index vô dụng, nó chỉ chặn các cột phía sau."
  wrong:
    - "Sau điều kiện khoảng `b > 10`, các entry không còn xếp theo `c`, nên không seek tiếp theo `c` được."
    - "Điều kiện khoảng vẫn dùng index. Nó chỉ làm các cột đứng sau không seek được nữa."
    - "`b > 10` đứng ngay sau `a =` nên vẫn thu hẹp được khoảng quét. Và `c` được lọc ngay trong index, chưa cần đọc bảng."
---

## Trả lời ngắn

Index `(a, b, c)` sắp theo `a`, rồi `b`, rồi `c`, như **danh bạ xếp theo họ rồi tên**. Nó chỉ dùng được cho **phần đầu bên trái**.

```mermaid
flowchart TD
  Q["Truy vấn thật"] --> E["Cột so sánh =<br/>đặt trước"]
  E --> R["Cột khoảng / ORDER BY<br/>đặt cuối"]
  R --> X["Cột sau cột khoảng<br/>chỉ còn để lọc"]
```



**3 ý phải nói:**

1. Dùng được cho tiền tố trái nhất.
2. Sau cột so sánh khoảng, cột sau chỉ để lọc.
3. Cột `=` trước, cột khoảng hoặc sắp xếp sau.

## 1. Index `(a, b, c)` dùng cho truy vấn nào?

Danh bạ xếp theo họ: tìm "họ Nguyễn" rất nhanh, nhưng tìm "tên Vinh" thì phải lật cả cuốn.

| Truy vấn | Dùng index? |
|---|---|
| `a = 1` | Có |
| `a = 1 AND b = 2` | Có |
| `a = 1 AND c = 3` | Tìm theo `a`, `c` chỉ để lọc |
| `b = 2` | Không tìm thẳng được |
| `a = 1 ORDER BY b` | Có, khỏi phải sắp xếp |

## 2. Vì sao cột so sánh khoảng đặt cuối?

Sau `>`, `<`, `BETWEEN`, các cột phía sau không còn xếp liền mạch nên chỉ lọc được.

```sql
WHERE status = 'PAID' AND created_at > now() - interval '7 days'
CREATE INDEX ON orders (status, created_at);  -- đúng: = trước, khoảng sau
```

## 3. Chỉ lọc theo `b` thì sao?

Không tìm thẳng được. **Skip scan** (MySQL 8.0.13+, PostgreSQL 18+) nhảy qua từng giá trị `a` rồi tìm `b`, chỉ đáng khi `a` có ít giá trị.

## Câu hỏi nối tiếp

- **Cột chọn lọc cao có phải luôn đặt đầu?** Không hẳn; cột luôn có mặt dạng `=` quan trọng hơn, như `(tenant_id, created_at)`.
- **`ORDER BY a ASC, b DESC` cần index gì?** `(a, b DESC)`.
- **Bẫy:** "Thứ tự điều kiện trong `WHERE` phải khớp thứ tự cột index." Optimizer không quan tâm thứ tự viết.
