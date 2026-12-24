---
title: "Covering index là gì? Index Scan, Index Only Scan và Bitmap Heap Scan khác nhau ra sao?"
level: mid
access: pro
order: 450
subtopic: indexes
tags: [index, covering-index, explain]
posts: [database-phan-3, explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, clustered-index-vs-heap-table, explain-vs-explain-analyze]
quiz:
  question: "PostgreSQL có index `(customer_id) INCLUDE (status)` trên `orders`. Câu nào có thể chạy Index Only Scan?"
  options:
    - "`SELECT status FROM orders WHERE customer_id = 7`"
    - "`SELECT * FROM orders WHERE customer_id = 7`"
    - "`SELECT total FROM orders WHERE customer_id = 7`"
    - "`SELECT status FROM orders WHERE total > 100`"
  answer: 0
  why: "Index Only Scan cần index chứa đủ mọi cột câu lệnh dùng; ở đây `customer_id` và `status` đều có. `SELECT *` hay cột `total` buộc phải đọc bảng, nên phá covering."
  wrong:
    - "`SELECT *` cần mọi cột, mà index chỉ có `customer_id` và `status`, nên phải đọc thêm bảng."
    - "`total` không nằm trong index, nên phải quay về bảng để lấy."
    - "Index không có `total` để lọc, nên câu này không tìm theo index đó được, nói gì tới Index Only Scan."
---

## Trả lời ngắn

**Covering index** chứa **đủ mọi cột** truy vấn cần, nên database trả kết quả từ index mà **không đọc bảng**: PostgreSQL hiện `Index Only Scan`, MySQL hiện `Using index`.

```mermaid
flowchart TD
  Q["Truy vấn"] --> I["Đọc index"]
  I -->|"index đủ cột"| O["Index Only Scan<br/>không đọc bảng"]
  I -->|"thiếu cột, ít dòng"| S["Index Scan<br/>nhảy sang bảng từng dòng"]
  I -->|"nhiều dòng hơn"| B["Bitmap Heap Scan<br/>đọc bảng theo page"]
```


**3 ý phải nói:**

1. Đủ cột thì không cần đọc bảng.
2. `SELECT *` gần như luôn phá covering.
3. PostgreSQL thêm cột phủ bằng `INCLUDE`.

## 1. Các kiểu scan khác nhau ra sao?

Giống tra từ điển: phần mục lục đã có nghĩa thì khỏi lật vào trang (covering); mục lục chỉ có số trang thì phải lật (index scan).

| Kiểu scan | Cách làm | Hợp khi |
|---|---|---|
| `Index Scan` | duyệt index, mỗi dòng đọc bảng một lần | ít dòng |
| `Index Only Scan` | chỉ đọc index | index đủ cột |
| `Bitmap Scan` | gom vị trí rồi đọc bảng theo thứ tự | vài nghìn tới vài trăm nghìn dòng |
| `Seq Scan` | đọc cả bảng | lấy phần lớn bảng |

## 2. Làm index phủ đủ cột thế nào?

```sql
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42;  -- Index Only Scan
```

Cột trong `INCLUDE` chỉ "chở theo" ở lá, không dùng để tìm. MySQL không có `INCLUDE`, phải thêm cột vào khoá.

## 3. `Index Only Scan` có chắc không đọc bảng?

Không chắc. Trang nào chưa được `VACUUM` đánh dấu "mọi dòng đều thấy được" thì vẫn phải đọc bảng. Xem `Heap Fetches` trong `EXPLAIN ANALYZE`; số lớn thì cần `VACUUM` thường hơn.

## Câu hỏi nối tiếp

- **Có nên biến mọi index thành covering?** Không: index to, ghi chậm, tốn bộ nhớ.
- **Khi nào planner chọn bitmap?** Số dòng trung bình, hoặc ghép điều kiện trên hai index.
- **Bẫy:** "Index Only Scan nghĩa là chắc chắn không đọc bảng." Còn tuỳ trang đã được `VACUUM` đánh dấu chưa.
