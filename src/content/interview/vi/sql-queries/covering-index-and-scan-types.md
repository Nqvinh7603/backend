---
title: "Covering index là gì? Index Scan, Index Only Scan và Bitmap Heap Scan khác nhau ra sao?"
level: mid
access: free
order: 330
tags: [index, covering-index, explain]
posts: [database-phan-3, explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, clustered-index-vs-heap-table, explain-vs-explain-analyze]
---

## Trả lời ngắn

Covering index là index chứa đủ mọi cột mà truy vấn cần, nên database trả kết quả từ index mà không phải đọc bảng. Trong PostgreSQL nó hiện là `Index Only Scan`, MySQL hiện `Using index` ở cột Extra. Index Scan đọc index rồi nhảy sang bảng cho từng dòng; Bitmap Heap Scan gom các vị trí từ index thành bitmap rồi đọc bảng theo thứ tự page — hợp với số dòng trung bình.

## Giải thích sâu

| Kiểu scan (PostgreSQL) | Cơ chế | Hợp khi |
|---|---|---|
| `Index Scan` | Duyệt index, mỗi entry một lần đọc heap (ngẫu nhiên) | Ít dòng, cần thứ tự index |
| `Index Only Scan` | Chỉ đọc index, kiểm visibility map | Index phủ đủ cột |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | Thu thập TID, sắp theo page, đọc heap tuần tự hơn | Hàng nghìn–trăm nghìn dòng, ghép nhiều index (BitmapAnd/Or) |
| `Seq Scan` | Đọc cả bảng | Phần lớn bảng |

```sql
-- PostgreSQL 11+: INCLUDE thêm cột "chở theo" ở lá, không thuộc khoá
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42 ORDER BY created_at;
```

**INCLUDE khác thêm cột vào khoá:** cột `INCLUDE` chỉ nằm ở lá, không tham gia sắp xếp, không dùng để tìm kiếm hay ràng buộc unique — nhờ đó có thể có `UNIQUE (email) INCLUDE (name)` mà unique chỉ áp lên `email`, và node trong gọn hơn. MySQL không có `INCLUDE`; phải thêm vào khoá. InnoDB secondary index luôn chứa sẵn PK nên `SELECT id` từ secondary index đã là covering.

**Bẫy của PostgreSQL:** `Index Only Scan` vẫn phải đọc heap nếu page chưa được đánh dấu all-visible trong visibility map. Xem `Heap Fetches` trong `EXPLAIN ANALYZE`; con số lớn nghĩa là cần `VACUUM` thường xuyên hơn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đừng biến mọi index thành covering: index to, ghi chậm, tốn buffer.
- `SELECT *` gần như luôn phá covering index — lý do thực tế để chỉ chọn cột cần.
- Hỏi tiếp: "Khi nào planner chọn bitmap?" → số dòng trung bình, hoặc ghép điều kiện `OR` trên hai index.
- **Hiểu lầm thường gặp:** "Index Only Scan nghĩa là chắc chắn không đọc bảng" — phụ thuộc visibility map.
