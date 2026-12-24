---
title: "Có những loại JOIN nào, và INNER JOIN khác LEFT JOIN thế nào?"
level: junior
access: pro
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
  wrong:
    - "`INNER JOIN` chỉ giữ cặp dòng khớp ở cả hai bảng, nên 3 khách chưa có đơn biến mất."
    - "Bị đảo: `INNER` mới là bên loại dòng không khớp, còn `LEFT` giữ mọi dòng của bảng trái."
    - "`LEFT JOIN` đã giữ dòng bảng trái không khớp rồi, không cần `UNION`."
---

## Trả lời ngắn

`INNER JOIN` chỉ giữ cặp dòng **khớp ở cả hai bảng**; `LEFT JOIN` giữ **mọi dòng bảng trái**, phần phải không khớp thành NULL. JOIN thêm **cột**; nối thêm **dòng** là việc của `UNION`.

```mermaid
flowchart TD
  Q["Cần giữ dòng nào?"] -->|"chỉ dòng khớp"| I["INNER JOIN"]
  Q -->|"mọi dòng trái"| L["LEFT JOIN"]
  Q -->|"dòng trái không khớp"| A["Anti-join:<br/>NOT EXISTS"]
  Q -->|"quan hệ cùng bảng"| S["Self join"]
```


**3 ý phải nói:**

1. INNER chỉ giữ dòng khớp.
2. LEFT giữ mọi dòng trái.
3. Self join cho quan hệ trong một bảng.

## 1. Các loại JOIN cho ra gì?

Giống ghép danh sách học sinh với danh sách điểm: INNER chỉ giữ bạn có điểm; LEFT giữ cả lớp, bạn chưa có điểm để trống.

| Loại | Kết quả |
|---|---|
| `INNER` | chỉ dòng khớp hai bên |
| `LEFT` | toàn bộ trái + phải khớp hoặc NULL |
| `FULL OUTER` | toàn bộ hai bên |
| `CROSS` | mọi cặp, m × n dòng |

## 2. Khi nào cần `LEFT JOIN`?

Khi phải **giữ cả dòng "không có gì"**, hoặc tìm **thứ chưa từng xảy ra**:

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
```

## Câu hỏi nối tiếp

- **Lọc bảng phải trong `WHERE` sau `LEFT JOIN`?** Nó thành INNER JOIN; đưa điều kiện vào `ON`.
- **Join 1–N ảnh hưởng gì?** Dòng cha bị lặp, `SUM` và `COUNT` của bảng cha có thể sai.
- **Bẫy:** "Dùng `UNION` để giữ dòng không khớp." `UNION` nối thêm dòng, không ghép cột.
