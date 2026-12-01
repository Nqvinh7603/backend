---
title: "Inverted index trong Elasticsearch là gì, text khác keyword thế nào?"
level: junior
access: free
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
---

## Trả lời ngắn

**Inverted index** ánh xạ **mỗi term tới danh sách document** chứa nó, như mục lục cuối sách. **`text`** qua analyzer để **tìm full-text**; **`keyword`** giữ nguyên chuỗi để **lọc chính xác**, sort, aggregate.

```mermaid
flowchart TD
  S["Máy Lạnh Mini"] -->|"text: analyzer"| T["máy · lạnh · mini"]
  T --> M["match: full-text"]
  S -->|"keyword: giữ nguyên"| K["Máy Lạnh Mini"]
  K --> F["term, sort, aggregate"]
```

**3 ý phải nói:**

1. **Inverted index**: term → danh sách document; tìm một từ là tra term, không quét mọi document.
2. **`text`** qua analyzer cho `match`; **`keyword`** nguyên chuỗi cho `term`, sort, aggregate; analyzer phải **giống nhau lúc index và lúc tìm**.
3. Tiếng Việt: **folding** bỏ dấu + **sub-field có dấu** được boost.

## 1. Analyzer gồm những gì?

- **Character filter** (0 hoặc nhiều): sửa chuỗi thô, ví dụ bỏ HTML.
- **Tokenizer** (đúng 1): cắt thành token.
- **Token filter** (0 hoặc nhiều): lowercase, stop word, synonym, stemming.

Analyzer chạy **cả lúc index lẫn lúc tìm**; hai bên phải khớp, nếu không query không ra gì.

## 2. Tìm tiếng Việt không dấu thế nào?

`lowercase` + `asciifolding` (đổi cả `đ` → `d`). Bỏ dấu làm nhiều từ khác nghĩa trùng nhau ("bàn", "bán", "bạn"), nên **giữ thêm sub-field có dấu** và boost nó để kết quả đúng dấu xếp trên.

```json
"name": {
  "type": "text",
  "analyzer": "vi_folding",
  "fields": {
    "accent": { "type": "text", "analyzer": "standard" },
    "raw":    { "type": "keyword" }
  }
}
```

## 3. Khi nào dùng `text`, khi nào `keyword`?

| Kiểu | Dùng cho | Truy vấn |
|---|---|---|
| `text` | Tên sản phẩm, mô tả, nội dung | `match` |
| `keyword` | Mã, email, trạng thái, tag | `term`/`terms`, sort, `terms` aggregation |
| Multi-field | Cần cả hai | `name` là `text`, `name.raw` là `keyword` |

Sort/aggregate dùng **doc values** (lưu theo cột cho từng document), không dùng inverted index; `text` không có doc values nên không sort được.

## Câu hỏi nối tiếp

- **`term` query trên field `text` thì sao?** Thường không ra kết quả, vì term đã bị lowercase và cắt.
- **Chặn mapping phình thế nào?** `dynamic: strict` cho index quan trọng để chuỗi lạ không tự thành `text` + `keyword`.
- **Đổi analyzer của field đã có dữ liệu được không?** Phải reindex.
- **Bẫy:** "Elasticsearch là database chính." Nó là index tìm kiếm; nguồn sự thật nên ở RDBMS.
