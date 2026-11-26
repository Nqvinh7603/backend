---
title: "Có những loại JOIN nào? INNER JOIN khác LEFT JOIN, và UNION khác JOIN ra sao?"
level: junior
access: free
order: 100
tags: [join, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by]
related: [left-join-filter-on-vs-where, join-fan-out-aggregation-wrong-sum, join-algorithms-nested-loop-hash-merge]
---

## Trả lời ngắn

`INNER JOIN` chỉ giữ cặp dòng khớp điều kiện ở cả hai bảng; `LEFT JOIN` giữ mọi dòng bảng trái, phần bảng phải không khớp thành NULL. Ngoài ra có `RIGHT`, `FULL OUTER`, `CROSS JOIN` và self join (bảng join với chính nó). JOIN ghép bảng theo chiều ngang (thêm cột), còn `UNION` nối kết quả theo chiều dọc (thêm dòng).

## Giải thích sâu

| Loại | Kết quả |
|---|---|
| `INNER` | Chỉ dòng khớp hai bên |
| `LEFT` | Toàn bộ trái + phải khớp hoặc NULL |
| `RIGHT` | Ngược lại của LEFT (hiếm dùng, viết lại thành LEFT) |
| `FULL OUTER` | Toàn bộ hai bên (MySQL không hỗ trợ, phải `UNION` hai LEFT) |
| `CROSS` | Tích Descartes m × n |

Cần `LEFT JOIN` khi phải giữ cả bản ghi "không có gì": liệt kê mọi khách hàng kèm số đơn, kể cả người chưa mua; tìm sản phẩm chưa từng được bán (anti-join):

```sql
SELECT p.id, p.name
FROM product p
LEFT JOIN order_item oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;
```

**Self join:** nhân viên và quản lý cùng bảng `employee(id, name, manager_id)`:

```sql
SELECT e.name, m.name AS manager
FROM employee e LEFT JOIN employee m ON m.id = e.manager_id;
```

**UNION vs UNION ALL:** cả hai nối các kết quả có cùng số cột và kiểu tương thích. `UNION` khử trùng (cần sort hoặc hash, tốn thêm), `UNION ALL` giữ nguyên mọi dòng và nhanh hơn. Mặc định dùng `UNION ALL` trừ khi thật sự cần khử trùng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Lọc bảng phải trong `WHERE` sau `LEFT JOIN` thì sao?" → biến thành INNER JOIN.
- Anti-join còn viết được bằng `NOT EXISTS`, an toàn với NULL hơn `NOT IN`.
- Nhắc join 1–N làm nhân dòng, ảnh hưởng `SUM`/`COUNT`.
- **Hiểu lầm thường gặp:** `UNION` và `UNION ALL` chỉ khác về hiệu năng — chúng cho kết quả khác nhau khi có dòng trùng.
