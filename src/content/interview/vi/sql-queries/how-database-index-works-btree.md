---
title: "Index là gì, vì sao làm truy vấn nhanh hơn, và vì sao database dùng B+tree?"
level: junior
access: free
order: 410
subtopic: indexes
tags: [index, b-tree]
posts: [database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [composite-index-leftmost-prefix, why-index-not-used-sargable-query, clustered-index-vs-heap-table]
quiz:
  question: "Vì sao tìm một khoá trong bảng một tỉ dòng qua B+tree chỉ cần vài lần đọc page?"
  options:
    - "B+tree luôn nằm trọn trong RAM nên không phải đọc đĩa"
    - "B+tree là cây nhị phân cân bằng, chỉ cần khoảng 30 bước"
    - "Index băm khoá ra thẳng vị trí dòng nên chỉ một bước"
    - "Mỗi page chứa hàng trăm khoá, cây rộng nên chỉ cao 3–4 tầng"
  answer: 3
  why: "Fan-out khoảng 500 khoá mỗi page làm cây thấp và rộng: 3–4 tầng đủ cho một tỉ dòng. Cây nhị phân cần khoảng 30 tầng, tức khoảng 30 lần đọc page, nên database không dùng."
---

## Trả lời ngắn

**Index** là cấu trúc phụ **sắp sẵn** giá trị của một hoặc vài cột, kèm con trỏ tới dòng, để tìm bằng **vài lần đọc page** thay vì quét cả bảng. Database dùng **B+tree** vì cây **thấp và rộng**: bảng một tỉ dòng chỉ cần **3–4 tầng**.

```mermaid
flowchart TD
  R["Root page<br/>hàng trăm khoá"] --> B["Branch page"]
  B --> L1["Lá: khoá + con trỏ"]
  L1 -->|"nối sang lá kế"| L2["Lá tiếp theo"]
  L1 -->|"con trỏ"| D["Dòng trong bảng"]
```

**3 ý phải nói:**

1. Index = **dữ liệu sắp sẵn + con trỏ dòng**: tìm bằng vài lần đọc page thay vì quét bảng.
2. **B+tree** fan-out ~500, chỉ **3–4 tầng** cho 1 tỉ dòng; **lá nối nhau** nên quét khoảng và sắp xếp rẻ.
3. Index **làm chậm ghi**; đừng thêm cho cột ít chọn lọc hay bảng nhỏ.

## 1. Vì sao không dùng cây nhị phân?

| Cây | Nhánh mỗi node | Độ cao cho 1 tỉ dòng |
|---|---|---|
| Nhị phân | 2 | ~30 tầng |
| B+tree | ~500 | 3–4 tầng |

Mỗi tầng có thể là **một lần đọc đĩa ngẫu nhiên**. Với B+tree, tầng gốc và nhánh thường đã nằm sẵn trong RAM.

## 2. B+tree khác B-tree ở đâu?

- **Dữ liệu chỉ ở lá**: node trong chỉ chứa khoá dẫn đường, nên mỗi page chứa nhiều khoá hơn, cây thấp hơn.
- **Lá nối thành danh sách**: `BETWEEN`, `>`, `ORDER BY ... LIMIT` chỉ cần tìm điểm đầu rồi đi tuần tự.
- **Luôn cân bằng**: mọi lá cùng độ sâu.

## 3. B+tree phục vụ được điều kiện nào?

| Được | Không tốt |
|---|---|
| `=`, `<`, `>`, `BETWEEN`, `IN` | `LIKE '%abc'` |
| `LIKE 'abc%'` | Hàm bọc cột, ví dụ `lower(email)` |
| `ORDER BY`, `MIN/MAX` | Phủ định `<>` |

## 4. Khi nào **không** nên thêm index?

- **Bảng ghi nhiều**: mỗi `INSERT/UPDATE/DELETE` cập nhật mọi index; 10 index thì ghi chậm hẳn.
- **Cột ít chọn lọc**: `gender`, `is_active` 95% true; planner sẽ quét bảng.
- **Bảng nhỏ** vài nghìn dòng: quét tuần tự đủ nhanh.
- **Index trùng**: `(a)` thừa khi đã có `(a, b)`.

Index còn tốn dung lượng và chiếm chỗ trong buffer pool.

## Câu hỏi nối tiếp

- **Page lớn bao nhiêu?** 8 KB ở PostgreSQL, 16 KB ở InnoDB.
- **Index có làm chậm ghi không?** Có, mỗi index thêm một lần ghi và WAL.
- **Tìm index không ai dùng?** `pg_stat_user_indexes` với `idx_scan = 0`.
- **Vậy nên index cột nào?** Cột hay nằm trong `WHERE`, `JOIN ... ON`, `ORDER BY`, có độ chọn lọc cao (email, mã đơn); điều kiện hay đi cùng nhau như `user_id` + `status` thì làm composite index.
- **Bẫy:** "B+tree mất cân bằng nên phải rebuild định kỳ." B+tree luôn cân bằng; rebuild chỉ để xử lý bloat.
