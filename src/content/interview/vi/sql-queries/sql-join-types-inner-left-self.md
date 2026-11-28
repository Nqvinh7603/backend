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

`INNER JOIN` chỉ giữ cặp dòng **khớp ở cả hai bảng**. `LEFT JOIN` giữ **mọi dòng bảng trái**, phần phải không khớp thành NULL. Ngoài ra có `RIGHT`, `FULL OUTER`, `CROSS` và **self join** (bảng join với chính nó). JOIN ghép **theo chiều ngang** (thêm cột), `UNION` nối **theo chiều dọc** (thêm dòng).

## 1. Các loại JOIN cho ra gì?

| Loại | Kết quả |
|---|---|
| `INNER` | Chỉ dòng khớp hai bên |
| `LEFT` | Toàn bộ trái + phải khớp hoặc NULL |
| `RIGHT` | Ngược lại của LEFT (hiếm dùng, viết lại thành LEFT) |
| `FULL OUTER` | Toàn bộ hai bên (MySQL không có, phải `UNION` hai LEFT) |
| `CROSS` | Tích Descartes m × n |

## 2. Khi nào cần `LEFT JOIN`?

Khi phải **giữ cả bản ghi "không có gì"**: mọi khách kèm số đơn, kể cả người chưa mua. Hoặc tìm **thứ chưa từng xảy ra** (anti-join):

```sql
SELECT p.id, p.name
FROM product p
LEFT JOIN order_item oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;   -- sản phẩm chưa bán được lần nào
```

## 3. Self join dùng làm gì?

Khi quan hệ nằm **trong cùng một bảng**, ví dụ nhân viên và quản lý:

```sql
SELECT e.name, m.name AS manager
FROM employee e LEFT JOIN employee m ON m.id = e.manager_id;
-- Giám đốc không có quản lý: manager = NULL
```

## 4. `UNION` khác `UNION ALL` thế nào?

| Tiêu chí | `UNION` | `UNION ALL` |
|---|---|---|
| Dòng trùng | Bị khử | Giữ nguyên |
| Chi phí | Thêm sort/hash | Rẻ hơn |
| Mặc định nên dùng | Khi thật sự cần khử trùng | Còn lại |

Cả hai đòi **cùng số cột** và kiểu tương thích.

## Tóm tắt

- `INNER` chỉ dòng khớp; `LEFT` giữ mọi dòng trái.
- Anti-join: `LEFT JOIN ... WHERE right.id IS NULL` hoặc `NOT EXISTS`.
- Self join cho quan hệ trong cùng bảng.
- JOIN thêm cột, UNION thêm dòng; ưu tiên `UNION ALL`.

## Câu hỏi nối tiếp

- **Lọc bảng phải trong `WHERE` sau `LEFT JOIN` thì sao?** Nó thành INNER JOIN; đưa điều kiện vào `ON`.
- **Join 1–N ảnh hưởng gì tới tổng?** Nhân dòng, làm `SUM`/`COUNT` của bảng cha sai.
- **Bẫy:** "`UNION` và `UNION ALL` chỉ khác hiệu năng." Chúng cho kết quả khác nhau khi có dòng trùng.
