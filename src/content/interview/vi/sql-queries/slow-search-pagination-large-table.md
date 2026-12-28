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

Đo bằng `EXPLAIN ANALYZE` trước. Thường có ba chỗ chậm: `LIKE '%từ%'` không dùng được B-tree, `OFFSET` lớn đọc rồi bỏ rất nhiều dòng, và `COUNT(*)` chạy lại ở mỗi trang.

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

## 1. `LIKE '%phone%'` quét cả bảng dù `name` có B-tree

Người dùng gõ `phone`, backend chạy `WHERE name LIKE '%phone%'`. B-tree xếp tên theo ký tự đầu, `%` đứng đầu thì không có điểm bắt đầu, nên PostgreSQL đọc hết bảng.

Đổi thành `'phone%'` thì index phục vụ được, nhưng kết quả thiếu `iphone 15`. Cách này hợp với mã đơn, số điện thoại.

Tìm chuỗi con trên bảng vài triệu dòng thì tạo index GIN với `pg_trgm`, nó tra theo cụm ba ký tự. Tìm theo từ, bỏ dấu, chịu gõ sai ở quy mô lớn thì chuyển sang full-text search hoặc Elasticsearch.

## 2. `OFFSET 200000` đọc rồi bỏ 200.000 dòng

Database phải đi qua 200.000 dòng đầu rồi mới tới trang cần trả. Keyset pagination nhớ dòng cuối của trang trước và lọc tiếp từ đó, nên trang sâu vẫn nhanh như trang đầu nếu có index đúng thứ tự. Đổi lại, người dùng không nhảy tới trang bất kỳ được. Chi tiết ở câu [OFFSET lớn chậm và thay bằng gì](https://steelreed.com/interview/sql-queries/offset-vs-keyset-pagination/).

## 3. `Page` của Spring Data chạy thêm `COUNT(*)`

Trả về `Page` thì Spring Data thường phải đếm tổng số dòng khớp, có khi chậm hơn cả câu lấy dữ liệu. Nếu giao diện chỉ cần nút "Trang sau", trả về `Slice` là đủ. Cần con số thì ghi "hơn 10.000 kết quả" hoặc cache số đếm.

## Câu hỏi nối tiếp

- **Có ai lật tới trang 5.000 không?** Thường là bot; nên giới hạn số trang tối đa.
- **Index trigram tốn gì?** Ghi chậm hơn và tốn dung lượng.
- **Bẫy:** Thêm B-tree cho `name` để `LIKE '%x%'` nhanh lên. Plan vẫn quét cả bảng, còn ghi thì chậm hơn.
