---
title: "Index là gì, vì sao làm truy vấn nhanh hơn, và vì sao database dùng B+tree?"
level: junior
access: pro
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
    - "Hash index tính hash của key ra thẳng vị trí dòng nên chỉ một bước"
    - "Mỗi page chứa hàng trăm khoá, cây rộng nên chỉ cao 3–4 tầng"
  answer: 3
  why: "Fan-out khoảng 500 khoá mỗi page làm cây thấp và rộng: 3–4 tầng đủ cho một tỉ dòng. Cây nhị phân cần khoảng 30 tầng, tức khoảng 30 lần đọc page, nên database không dùng."
  wrong:
    - "Index của bảng một tỉ dòng thường lớn hơn RAM. Ít lần đọc là nhờ cây thấp, không phải nhờ nằm sẵn trong bộ nhớ."
    - "B+tree không phải cây nhị phân: mỗi node có hàng trăm nhánh. Cây nhị phân mới cần khoảng 30 lần đọc page."
    - "B+tree không hash key mà so khoá từ gốc xuống lá. Hash ra thẳng vị trí là cách của hash index, một loại khác."
---

## Trả lời ngắn

**Index** là bản **sắp sẵn** của vài cột kèm con trỏ dòng, tìm bằng **vài lần đọc** thay vì quét bảng. **B+tree** thấp và rộng: một tỉ dòng chỉ **3–4 tầng**.

```mermaid
flowchart TD
  R["Root page<br/>hàng trăm khoá"] --> B["Branch page"]
  B --> L1["Lá: khoá + con trỏ"]
  L1 -->|"nối sang lá kế"| L2["Lá tiếp theo"]
  L1 -->|"con trỏ"| D["Dòng trong bảng"]
```



**3 ý phải nói:**

1. Dữ liệu sắp sẵn + con trỏ dòng.
2. Lá nối nhau: tìm khoảng rẻ.
3. Index làm ghi chậm hơn.

## 1. Vì sao B+tree mà không phải cây nhị phân?

Giống mục lục sách: tra chương, rồi mục, rồi trang, chỉ vài bước dù sách dày.

| Cây | Nhánh mỗi node | Độ cao cho 1 tỉ dòng |
|---|---|---|
| Nhị phân | 2 | ~30 tầng |
| B+tree | ~500 | 3–4 tầng |

Mỗi tầng có thể là một lần đọc đĩa, nên càng thấp càng nhanh.

## 2. B+tree phục vụ điều kiện nào?

| Được | Không tốt |
|---|---|
| `=`, `<`, `>`, `BETWEEN`, `IN` | `LIKE '%abc'` |
| `LIKE 'abc%'` | hàm bọc cột, như `lower(email)` |
| `ORDER BY`, `MIN/MAX` | `<>` |

Lá nối thành danh sách, nên tìm khoảng chỉ cần tìm điểm đầu rồi đi tuần tự.

## 3. Khi nào không nên thêm index?

- Bảng **ghi nhiều**: mỗi lần ghi phải cập nhật mọi index.
- Cột **ít giá trị** như `is_active` (95% true).
- Bảng **nhỏ** vài nghìn dòng.
- Index **trùng**: có `(a, b)` thì `(a)` thừa.

## Câu hỏi nối tiếp

- **Page lớn bao nhiêu?** 8 KB ở PostgreSQL, 16 KB ở InnoDB.
- **Tìm index không ai dùng?** `pg_stat_user_indexes` với `idx_scan = 0`.
- **Bẫy:** "B+tree mất cân bằng nên phải rebuild định kỳ." B+tree luôn cân bằng; rebuild chỉ để xử lý phình.
