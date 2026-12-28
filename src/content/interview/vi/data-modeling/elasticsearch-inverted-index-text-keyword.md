---
title: "Inverted index trong Elasticsearch là gì, text khác keyword thế nào?"
level: junior
access: pro
order: 910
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

Inverted index lưu mỗi từ kèm danh sách document chứa từ đó. `text` qua analyzer để tìm full-text, `keyword` giữ nguyên chuỗi để lọc chính xác.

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

## 1. Inverted index ánh xạ từ tới document

Lưu document 1 tên "Máy Lạnh Mini" và document 2 tên "Quạt Mini". Elasticsearch cắt tên thành từ, đổi chữ thường, rồi ghi `mini → [1, 2]`, `lạnh → [1]`, `quạt → [2]`. Người dùng gõ "Mini" thì nó tra thẳng dòng `mini`, không phải đọc từng document.

Phần cắt từ và đổi chữ thường là của analyzer. Nó chạy cả lúc ghi lẫn lúc tìm, và hai bên phải cho ra cùng dạng từ thì mới khớp.

## 2. Lọc chính xác bằng `keyword` thay vì `text`

Field `status` bị map thành `text`, nên giá trị `PAID` vào index chỉ còn `paid`. Truy vấn `term` không qua analyzer, nó tìm đúng chữ `PAID` và không thấy. Đổi sang `keyword` là hết.

| Kiểu | Dùng cho | Truy vấn |
|---|---|---|
| `text` | tên sản phẩm, mô tả | `match` |
| `keyword` | mã, email, trạng thái | `term`, sort, aggregate |

Field cần cả hai thì khai `name` là `text` kèm field con `name.raw` là `keyword`.

## 3. Tìm tiếng Việt không dấu bằng `asciifolding`

Muốn gõ "may lanh" vẫn ra "máy lạnh" thì tạo analyzer riêng có `lowercase` và `asciifolding`; bộ lọc sau bỏ dấu, `đ` thành `d`. Bỏ dấu thì "bàn", "bán", "bạn" đều thành `ban`, nên giữ thêm field con `accent` còn dấu và tăng điểm cho nó lúc tìm:

```json
"name": { "type": "text", "analyzer": "vi_folding",
  "fields": { "accent": { "type": "text" }, "raw": { "type": "keyword" } } }
```

## Câu hỏi nối tiếp

- **Đổi analyzer của field đã có dữ liệu được không?** Không, phải reindex sang index mới.
- **Chặn mapping phình thế nào?** Đặt `dynamic: strict`, document có field lạ sẽ bị từ chối.
- **Bẫy:** Dùng Elasticsearch làm database chính thì mất transaction và khoá ngoại. Giữ bản gốc ở DB quan hệ, index hỏng thì dựng lại từ đó.
