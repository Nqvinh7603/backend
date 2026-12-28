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

Covering index chứa đủ mọi cột truy vấn cần, nên database trả kết quả từ index mà không đọc bảng. PostgreSQL hiện `Index Only Scan`, MySQL hiện `Using index`.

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

## 1. Thêm `total` vào `INCLUDE` để có Index Only Scan

Khách 42 có 300 đơn. Nếu index chỉ có `(customer_id, created_at)`, câu dưới đây tìm ra 300 entry rồi còn phải sang bảng lấy `total` cho từng đơn. Đưa `total` vào index thì bỏ được bước đó:

```sql
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42;  -- Index Only Scan
```

Cột trong `INCLUDE` chỉ được lưu kèm ở lá, không dùng để tìm. Truy vấn lấy thêm một cột ngoài index, hoặc viết `SELECT *`, là phải đọc bảng. MySQL không có `INCLUDE` nên phải thêm cột vào khoá của index.

## 2. Bốn kiểu scan trong `EXPLAIN` của PostgreSQL

| Kiểu scan | Cách làm | Hợp khi |
|---|---|---|
| `Index Scan` | duyệt index, sang bảng theo từng dòng | ít dòng |
| `Index Only Scan` | đọc index, chỉ sang bảng khi cần kiểm tra dòng | index đủ cột |
| `Bitmap Heap Scan` | gom vị trí rồi đọc bảng theo thứ tự page | số dòng trung bình |
| `Seq Scan` | đọc cả bảng | lấy phần lớn bảng |

Với bitmap, nhiều dòng chung một page thì page đó chỉ đọc một lần.

## 3. `Heap Fetches` cao vì bảng chưa được `VACUUM`

Index không ghi dòng nào đang nhìn thấy được. Page nào chưa được `VACUUM` đánh dấu là mọi dòng đều thấy được thì PostgreSQL vẫn phải mở bảng ra kiểm tra. `EXPLAIN ANALYZE` đếm số lần này ở `Heap Fetches`. Số lớn thì cần `VACUUM` thường hơn.

## Câu hỏi nối tiếp

- **Có nên biến mọi index thành covering?** Không. Index to hơn và ghi chậm hơn.
- **Planner còn dùng bitmap khi nào?** Khi ghép điều kiện nằm trên hai index khác nhau.
- **Bẫy:** Plan ghi `Index Only Scan` vẫn có thể đọc bảng hàng loạt nếu bảng vừa cập nhật nhiều. Xem cả `Heap Fetches`.
