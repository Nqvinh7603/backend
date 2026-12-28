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

Index là bản sắp sẵn của vài cột kèm con trỏ tới dòng, nên tìm bằng vài lần đọc thay vì quét cả bảng. B+tree thấp và rộng: một tỉ dòng chỉ cần 3–4 tầng.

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

## 1. B+tree tìm một khoá trong tỉ dòng qua 3–4 tầng

Với `WHERE id = 734512`, database đọc root page, so khoá để chọn page con, đi xuống tới lá rồi theo con trỏ sang dòng trong bảng. Mỗi tầng là một lần đọc page.

Một page chứa hàng trăm khoá. Lấy 500 cho dễ tính: ba tầng phủ 500 × 500 × 500 = 125 triệu khoá, thêm tầng thứ tư là 62,5 tỉ. Cây nhị phân chỉ rẽ hai nhánh mỗi node nên cần khoảng 30 tầng cho một tỉ dòng, tức khoảng 30 lần đọc page.

## 2. Điều kiện dùng được và không dùng được B+tree

Các khoá xếp theo thứ tự và lá nối với nhau. Tìm khoảng như `BETWEEN` chỉ cần tìm điểm đầu rồi đọc tiếp sang lá kế.

| Dùng được | Không tốt |
|---|---|
| `=`, `<`, `>`, `BETWEEN`, `IN` | `LIKE '%abc'` |
| `LIKE 'abc%'` | hàm bọc cột, như `lower(email)` |
| `ORDER BY`, `MIN/MAX` | `<>` |

Trong PostgreSQL, `LIKE 'abc%'` cần index dùng collation `C` hoặc khai báo `text_pattern_ops`.

## 3. Trường hợp không nên thêm index

Mỗi lần `INSERT`, database phải ghi thêm vào mọi index của bảng. Cân nhắc kỹ khi gặp:

- Bảng ghi nhiều mà ít đọc.
- Cột ít giá trị như `is_active`, khi 95% dòng là `true`.
- Bảng nhỏ, chỉ vài nghìn dòng.
- Index trùng: có `(a, b)` rồi thì `(a)` thường thừa.

## Câu hỏi nối tiếp

- **Page lớn bao nhiêu?** 8 KB ở PostgreSQL, 16 KB ở InnoDB.
- **Tìm index không ai dùng bằng cách nào?** Xem `pg_stat_user_indexes`, các dòng có `idx_scan = 0`.
- **Bẫy:** Đặt lịch rebuild index hằng tuần vì sợ cây lệch là việc thừa. B+tree tự giữ cân bằng khi ghi; chỉ rebuild khi index bị phình.
