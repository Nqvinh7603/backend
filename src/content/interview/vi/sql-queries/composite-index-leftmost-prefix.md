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

Index `(a, b, c)` sắp theo `a`, cùng `a` thì theo `b`, cùng `b` thì theo `c`. Nó tìm nhanh khi điều kiện bắt đầu từ cột trái.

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

## 1. Index `(a, b, c)` cần điều kiện trên cột `a`

Giả sử index có bốn entry `(1,2,9)`, `(1,5,3)`, `(2,2,1)`, `(3,2,4)`. Các entry `a = 1` nằm liền nhau nên đọc một đoạn là đủ. Các entry `b = 2` nằm ở vị trí 1, 3 và 4 nên không nhảy thẳng tới được.

| Truy vấn | Dùng index? |
|---|---|
| `a = 1` | Có |
| `a = 1 AND b = 2` | Có |
| `a = 1 AND c = 3` | Tìm theo `a`, `c` chỉ để lọc |
| `b = 2` | Không tìm thẳng được |
| `a = 1 ORDER BY b` | Có, khỏi phải sắp xếp |

## 2. Cột so sánh khoảng đặt sau cột so sánh bằng

Câu lấy đơn đã thanh toán trong 7 ngày:

```sql
WHERE status = 'PAID' AND created_at > now() - interval '7 days'
CREATE INDEX ON orders (status, created_at);  -- đúng: = trước, khoảng sau
```

Index này nhảy tới `PAID` ở mốc 7 ngày trước rồi đọc một mạch. Đảo hai cột thì phải đọc đơn ở mọi trạng thái trong 7 ngày.

Với `a = 1 AND b > 10 AND c = 5`, index thu hẹp theo `a` và khoảng `b`. Trong khoảng đó `c` không còn xếp thứ tự nên chỉ để lọc.

## 3. Skip scan khi truy vấn chỉ lọc theo `b`

MySQL 8.0.13+ và PostgreSQL 18+ có thể đi qua từng giá trị `a` rồi tìm `b`, chỉ đáng khi `a` có ít giá trị. Truy vấn chạy nhiều thì nên có index riêng cho `b`.

## Câu hỏi nối tiếp

- **Cột chọn lọc cao có phải luôn đặt đầu?** Không hẳn; ưu tiên cột luôn có mặt dạng `=`, như `(tenant_id, created_at)`.
- **`ORDER BY a ASC, b DESC` cần index gì?** `(a, b DESC)`.
- **Bẫy:** Đảo điều kiện trong `WHERE` cho khớp index là vô ích, optimizer tự sắp. Thứ tự cột lúc tạo index mới quan trọng.
