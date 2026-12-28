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

`INNER JOIN` chỉ giữ cặp dòng khớp ở cả hai bảng. `LEFT JOIN` giữ mọi dòng bảng trái, phần phải không khớp thành NULL. JOIN ghép cột, còn nối thêm dòng là việc của `UNION`.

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

## 1. INNER JOIN làm mất 3 khách chưa có đơn

Bảng `customers` có 10 khách, 3 người chưa mua gì. Báo cáo viết bằng `INNER JOIN orders` chỉ hiện 7 khách, vì 3 người kia không có đơn nào để ghép. Đổi sang `LEFT JOIN` thì đủ 10, ba người đó có các cột đơn hàng là NULL.

| Loại | Kết quả |
|---|---|
| `INNER` | chỉ dòng khớp hai bên |
| `LEFT` | toàn bộ trái, phải khớp hoặc NULL |
| `RIGHT` | như `LEFT`, đổi vai hai bảng |
| `FULL OUTER` | toàn bộ hai bên |
| `CROSS` | mọi cặp, m × n dòng |

## 2. LEFT JOIN kèm `IS NULL` tìm sản phẩm chưa bán

```sql
SELECT p.id, p.name
FROM product p
LEFT JOIN order_item oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;   -- sản phẩm chưa bán được lần nào
```

Sản phẩm đã bán thì `oi.product_id` có giá trị và bị `WHERE` loại, chỉ còn những sản phẩm không ghép được với dòng nào. Kiểu lọc này gọi là anti-join, viết bằng `NOT EXISTS` cũng ra cùng kết quả.

## 3. Self join lấy tên quản lý từ chính bảng `employee`

```sql
SELECT e.name, m.name AS manager
FROM employee e LEFT JOIN employee m ON m.id = e.manager_id;
```

Quản lý cũng là nhân viên, nên bảng được dùng hai lần với hai alias: `e` là nhân viên, `m` là người quản lý. Giám đốc có `manager_id` là NULL, dùng `INNER JOIN` ở đây thì giám đốc biến khỏi danh sách.

## Câu hỏi nối tiếp

- **Lọc cột bảng phải trong `WHERE` sau `LEFT JOIN` thì sao?** Dòng NULL bị loại, kết quả như INNER JOIN. Muốn giữ thì đưa điều kiện vào `ON`.
- **Join 1–N ảnh hưởng gì tới tổng?** Khách có 3 đơn lặp thành 3 dòng, nên `SUM` một cột của bảng khách bị cộng 3 lần.
- **Bẫy:** Dùng `UNION` để giữ dòng không khớp là sai công cụ. `UNION` nối thêm dòng, không ghép cột.
