---
title: "Có những loại JOIN nào, và INNER JOIN khác LEFT JOIN thế nào?"
level: junior
access: free
order: 210
subtopic: joins-subqueries
tags: [join, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by]
related: [left-join-filter-on-vs-where, join-fan-out-aggregation-wrong-sum, join-algorithms-nested-loop-hash-merge, sql-union-vs-union-all]
quiz:
  question: "Bảng `customers` có 10 khách, 3 khách chưa có đơn. Với 3 khách đó, `INNER JOIN orders` và `LEFT JOIN orders` khác nhau thế nào?"
  options:
    - "Cả hai đều giữ 3 khách đó, cột đơn hàng là NULL"
    - "`INNER` loại 3 khách đó; `LEFT` giữ lại, cột đơn hàng là NULL"
    - "`INNER` giữ lại với cột NULL; `LEFT` loại 3 khách đó"
    - "Cả hai đều loại; muốn giữ lại phải dùng `UNION`"
  answer: 1
  why: "`INNER JOIN` chỉ giữ cặp dòng khớp ở cả hai bảng; `LEFT JOIN` giữ mọi dòng bảng trái, phần phải không khớp thành NULL. `UNION` nối thêm dòng, không phải cách giữ dòng không khớp."
---

## Trả lời ngắn

`INNER JOIN` chỉ giữ cặp dòng **khớp ở cả hai bảng**; `LEFT JOIN` giữ **mọi dòng bảng trái**, phần phải không khớp thành NULL. JOIN ghép **theo chiều ngang** (thêm cột); nối thêm dòng là việc của `UNION`.

```mermaid
flowchart TD
  Q["Cần giữ dòng nào?"] -->|"chỉ dòng khớp"| I["INNER JOIN"]
  Q -->|"mọi dòng trái"| L["LEFT JOIN"]
  Q -->|"dòng trái không khớp"| A["Anti-join:<br/>NOT EXISTS"]
  Q -->|"quan hệ cùng bảng"| S["Self join"]
```

**3 ý phải nói:**

1. **`INNER`** chỉ giữ dòng khớp cả hai bảng; **`LEFT`** giữ mọi dòng trái, phần phải không khớp thành NULL.
2. Anti-join: **`LEFT JOIN ... WHERE right.id IS NULL`** hoặc **`NOT EXISTS`**.
3. **Self join** cho quan hệ trong cùng bảng (nhân viên và quản lý); JOIN thêm **cột**, `UNION` thêm **dòng**.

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

## Câu hỏi nối tiếp

- **Lọc bảng phải trong `WHERE` sau `LEFT JOIN` thì sao?** Nó thành INNER JOIN; đưa điều kiện vào `ON`.
- **Join 1–N ảnh hưởng gì tới tổng?** Nhân dòng, làm `SUM`/`COUNT` của bảng cha sai.

::::deep[Một bộ dữ liệu nhỏ, chạy qua từng loại JOIN]
`customer`: (1, An), (2, Bình), (3, Chi). `orders`: (10, customer 1), (11, customer 1), (12, customer 4).

| Câu | Số dòng | Dòng trả về |
|---|---|---|
| `customer c JOIN orders o ON o.customer_id = c.id` | 2 | An–10, An–11 |
| `customer c LEFT JOIN orders o ON ...` | 4 | An–10, An–11, Bình–NULL, Chi–NULL |
| `customer c RIGHT JOIN orders o ON ...` | 3 | An–10, An–11, NULL–12 |
| `customer c FULL JOIN orders o ON ...` | 5 | An–10, An–11, Bình–NULL, Chi–NULL, NULL–12 |
| `customer c CROSS JOIN orders o` | 9 | 3 × 3 cặp |

Nhận xét đáng nói khi phỏng vấn:

- An xuất hiện **hai lần** vì có hai đơn: join 1–N nhân dòng bảng cha.
- Đơn 12 trỏ tới khách 4 **không tồn tại**: chỉ RIGHT/FULL mới thấy; đây là dấu hiệu thiếu foreign key.
- MySQL không có `FULL JOIN`: viết `LEFT JOIN ... UNION ALL` phần `RIGHT JOIN ... WHERE c.id IS NULL`.
- `JOIN ... USING (col)` và `NATURAL JOIN` tự ghép theo tên cột; `NATURAL JOIN` nguy hiểm vì thêm một cột trùng tên (như `created_at`) là âm thầm đổi điều kiện join.
::::
