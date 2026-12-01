---
title: "Covering index là gì? Index Scan, Index Only Scan và Bitmap Heap Scan khác nhau ra sao?"
level: mid
access: free
order: 440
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

1. Covering index trả kết quả **không cần đọc bảng**; **`SELECT *`** gần như luôn phá covering.
2. PostgreSQL thêm cột phủ bằng **`INCLUDE`**; MySQL thêm cột vào khoá.
3. **Bitmap scan** hợp số dòng trung bình hoặc ghép điều kiện; **`Heap Fetches`** cao thì cần `VACUUM` thường hơn.

## 1. Các kiểu scan khác nhau ra sao?

| Kiểu scan (PostgreSQL) | Cách làm | Hợp khi |
|---|---|---|
| `Index Scan` | Duyệt index, mỗi entry đọc heap một lần (ngẫu nhiên) | Ít dòng, cần thứ tự index |
| `Index Only Scan` | Chỉ đọc index, kiểm visibility map | Index phủ đủ cột |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | Gom TID, sắp theo page, đọc heap tuần tự hơn | Hàng nghìn đến trăm nghìn dòng, ghép nhiều index |
| `Seq Scan` | Đọc cả bảng | Lấy phần lớn bảng |

## 2. Làm index phủ đủ cột thế nào?

```sql
-- PostgreSQL 11+: INCLUDE thêm cột "chở theo" ở lá
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42 ORDER BY created_at;
-- Index Only Scan
```

## 3. `INCLUDE` khác thêm cột vào khoá thế nào?

- **Chỉ nằm ở lá**: không tham gia sắp xếp, không dùng để tìm, node trong gọn hơn.
- **Không thuộc unique**: `UNIQUE (email) INCLUDE (name)` chỉ ép duy nhất trên `email`.
- **MySQL không có `INCLUDE`**: phải thêm vào khoá. Secondary index InnoDB luôn chứa PK, nên `SELECT id` từ nó đã là covering.

## 4. `Index Only Scan` có chắc không đọc bảng?

**Không chắc.** Page chưa được đánh dấu **all-visible** trong visibility map thì vẫn phải đọc heap để kiểm tra MVCC. Xem dòng `Heap Fetches` trong `EXPLAIN ANALYZE`; số lớn nghĩa là cần `VACUUM` thường hơn.

## Câu hỏi nối tiếp

- **Khi nào planner chọn bitmap?** Số dòng trung bình, hoặc ghép điều kiện `OR`/`AND` trên hai index (BitmapOr/BitmapAnd).
- **Có nên biến mọi index thành covering?** Không: index to, ghi chậm, tốn buffer.
- **Bẫy:** "Index Only Scan nghĩa là chắc chắn không đọc bảng." Còn phụ thuộc visibility map.

::::deep[Visibility map và chi phí covering]
Visibility map đánh dấu từng page heap là all-visible khi mọi dòng trong đó đã nhìn thấy được với mọi transaction; `VACUUM` là thứ đặt bit này, và bất kỳ ghi nào lên page sẽ xoá nó. Bảng ghi liên tục vì vậy ít hưởng Index Only Scan. Thêm cột vào index làm lá to hơn, ít entry trên mỗi page hơn, nên chỉ đáng với truy vấn nóng.
::::
