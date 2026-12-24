---
title: "Inverted index trong Elasticsearch là gì, text khác keyword thế nào?"
level: junior
access: pro
order: 810
subtopic: elasticsearch
tags: [elasticsearch, full-text-search, analyzer]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-bool-filter-nested-refresh, elasticsearch-reindex-analyzer-shard-count]
quiz:
  question: "Field `status` có giá trị như `PAID`, cần lọc chính xác bằng `term` và aggregate. Nên map kiểu gì?"
  options:
    - "`keyword`: giữ nguyên chuỗi, dùng cho `term`, sort, aggregate"
    - "`text`, vì analyzer giúp khớp chính xác hơn"
    - "`text`, vì chỉ `text` mới được đưa vào inverted index"
    - "Kiểu nào cũng được, `term` trên `text` cho cùng kết quả"
  answer: 0
  why: "`keyword` lưu nguyên chuỗi nên `term` khớp đúng và aggregate được. `text` qua analyzer (ví dụ thành `paid`), nên `term` với `PAID` có thể không ra gì."
  wrong:
    - "Analyzer tách từ và đổi về chữ thường, hợp tìm full-text. Khớp chính xác cần chuỗi giữ nguyên."
    - "`keyword` cũng vào inverted index, chỉ là nguyên chuỗi thành một term thay vì bị tách từ."
    - "`text` lưu term đã qua analyzer, ví dụ `paid`, nên `term` với `PAID` không khớp; aggregate trên `text` mặc định cũng bị chặn."
---

## Trả lời ngắn

**Inverted index** ánh xạ **mỗi từ tới danh sách document** chứa nó, như mục lục cuối sách. **`text`** qua bộ phân tích (analyzer) để tìm full-text; **`keyword`** giữ nguyên chuỗi để lọc chính xác.

```mermaid
flowchart TD
  S["Máy Lạnh Mini"] -->|"text: analyzer"| T["máy · lạnh · mini"]
  T --> M["match: full-text"]
  S -->|"keyword: giữ nguyên"| K["Máy Lạnh Mini"]
  K --> F["term, sort, aggregate"]
```

**3 ý phải nói:**

1. Tra từ, không quét document.
2. `text` để tìm, `keyword` để lọc.
3. Tiếng Việt: bỏ dấu kèm bản có dấu.

## 1. Inverted index là gì?

Giống mục lục cuối sách: tra "transaction" thấy ngay trang 12, 40, 87, khỏi lật cả cuốn. Analyzer cắt chuỗi thành từ, đổi chữ thường, tuỳ cấu hình còn bỏ dấu, bỏ HTML; nó chạy **cả lúc ghi lẫn lúc tìm**, hai bên phải giống nhau.

## 2. Khi nào `text`, khi nào `keyword`?

| Kiểu | Dùng cho | Truy vấn |
|---|---|---|
| `text` | tên sản phẩm, mô tả | `match` |
| `keyword` | mã, email, trạng thái | `term`, sort, aggregate |
| cả hai | cần cả tìm lẫn lọc | `name` là `text`, `name.raw` là `keyword` |

Trạng thái `PAID` map `text` sẽ thành `paid`, nên `term` với `PAID` không ra gì.

## 3. Tìm tiếng Việt không dấu thế nào?

Dùng `lowercase` + `asciifolding` (bỏ dấu, `đ` thành `d`). Bỏ dấu làm nhiều từ trùng nhau ("bàn", "bán", "bạn"), nên giữ thêm **field con có dấu** và tăng điểm cho nó:

```json
"name": { "type": "text", "analyzer": "vi_folding",
  "fields": { "accent": { "type": "text" }, "raw": { "type": "keyword" } } }
```

## Câu hỏi nối tiếp

- **Đổi analyzer của field đã có dữ liệu được không?** Không, phải reindex sang index mới.
- **Chặn mapping phình thế nào?** `dynamic: strict` để chuỗi lạ không tự thành field mới.
- **Bẫy:** "Elasticsearch là database chính." Nó là index tìm kiếm; nguồn sự thật nên ở DB quan hệ.
