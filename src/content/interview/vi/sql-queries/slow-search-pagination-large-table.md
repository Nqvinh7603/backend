---
title: "Trang danh sách tìm kiếm bằng LIKE và phân trang chạy chậm khi bảng lớn, bạn xử lý thế nào?"
level: senior
access: max
order: 560
subtopic: query-tuning
tier: extended
tags: [performance, pagination, search, index]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [spring-data-pagination-pageable, jpa-specification-dynamic-filtering, offset-vs-keyset-pagination]
quiz:
  question: "PostgreSQL: `WHERE name LIKE '%phone%'` vẫn quét cả bảng dù có B-tree trên `name`. Cách sửa hợp lý là gì?"
  options:
    - "Thêm một B-tree thứ hai trên `lower(name)`"
    - "Đổi thành `LIKE 'phone%'`, kết quả vẫn y như cũ"
    - "Tăng `work_mem` để quét cả bảng nhanh hơn"
    - "Index trigram (`pg_trgm`) dạng GIN, hoặc full-text search"
  answer: 3
  why: "B-tree chỉ tìm theo tiền tố, nên `%` ở đầu làm nó vô dụng; trigram GIN tìm được chuỗi con. `LIKE 'phone%'` nhanh nhưng đổi ý nghĩa: bỏ sót tên có `phone` ở giữa."
  wrong:
    - "`lower(name)` chỉ giúp so không phân biệt hoa thường. `%` ở đầu thì B-tree nào cũng không seek được."
    - "Kết quả đổi: `LIKE 'phone%'` bỏ sót tên có `phone` ở giữa, ví dụ `iphone 15`."
    - "`work_mem` là bộ nhớ cho sort và hash, không làm việc đọc cả bảng nhanh hơn."
---

## Trả lời ngắn

Ba nguồn chậm hay gặp: **`LIKE '%từ%'`** không dùng được B-tree, **`OFFSET` lớn** đọc rồi bỏ rất nhiều dòng, **`COUNT(*)`** chạy lại mỗi trang. Đo bằng `EXPLAIN ANALYZE` trước, rồi sửa từng nguồn.

```mermaid
flowchart TD
  S["Trang tìm kiếm chậm"] --> L["LIKE '%từ%'<br/>→ trigram, full-text"]
  S --> O["OFFSET lớn<br/>→ keyset pagination"]
  S --> C["COUNT(*) mỗi trang<br/>→ bỏ, ước lượng, cache"]
```


**3 ý phải nói:**

1. Đo trước khi sửa.
2. `%x%` cần trigram; trang sâu dùng keyset.
3. Bỏ `COUNT(*)` mỗi trang.

## 1. Tìm kiếm chậm thì đổi sang gì?

Giống tìm chữ trong từ điển: tra theo chữ đầu thì nhanh, tìm chữ nằm giữa từ thì phải lật cả cuốn, trừ khi có một bảng tra riêng cho từng mảnh chữ.

| Cách | Hợp khi |
|---|---|
| `LIKE 'abc%'` + B-tree | tìm theo đầu chuỗi (mã đơn, số điện thoại) |
| `pg_trgm` + GIN | chứa chuỗi con, vài triệu dòng |
| Full-text, Elasticsearch | tìm theo từ, gõ sai, bỏ dấu, quy mô lớn |

Đổi `'%phone%'` thành `'phone%'` thì nhanh nhưng **đổi nghĩa**: bỏ sót tên có `phone` ở giữa.

## 2. OFFSET lớn và câu đếm?

- `OFFSET 200000` đọc rồi bỏ 200.000 dòng; **keyset** lọc theo dòng cuối trang trước. Chi tiết ở câu [OFFSET lớn chậm và thay bằng gì](https://steelreed.com/interview/sql-queries/offset-vs-keyset-pagination/).
- Thay `COUNT(*)` bằng **`Slice`** (chỉ biết còn trang sau), hiện "hơn 10.000 kết quả", hoặc cache số đếm.

## Câu hỏi nối tiếp

- **Người dùng có thật sự lật tới trang 5.000?** Thường là bot; giới hạn số trang tối đa.
- **Index trigram tốn gì?** Ghi chậm hơn và tốn dung lượng.
- **Bẫy:** "Thêm index cho `name` là `LIKE '%x%'` nhanh." B-tree không giúp được khi `%` đứng đầu.
