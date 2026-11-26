---
title: "Inverted index trong Elasticsearch là gì, text khác keyword thế nào?"
level: junior
access: free
order: 1040
tags: [elasticsearch, full-text-search, analyzer]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-bool-filter-nested-refresh, elasticsearch-reindex-analyzer-shard-count]
---

## Trả lời ngắn

Inverted index ánh xạ mỗi term tới danh sách document chứa nó (kèm vị trí, tần suất), giống mục lục cuối sách, nên tìm một từ chỉ là tra term chứ không quét mọi document. Field `text` đi qua analyzer, bị cắt thành token để tìm full-text với `match`; field `keyword` giữ nguyên cả chuỗi để lọc chính xác (`term`), sort và aggregate.

## Giải thích sâu

### Analyzer

Gồm 0+ character filter (sửa chuỗi thô, ví dụ bỏ HTML), đúng 1 tokenizer (cắt token), và 0+ token filter (lowercase, stop word, synonym, stemming). Analyzer chạy cả lúc index và lúc tìm; hai bên phải khớp, nếu không query không tìm thấy gì.

Tìm tiếng Việt không dấu: `lowercase` + `asciifolding` (đổi cả `đ` → `d`). Vì bỏ dấu làm nhiều từ khác nghĩa trùng nhau ("bàn", "bán", "bạn"), nên giữ thêm sub-field có dấu và boost nó để kết quả đúng dấu xếp trên.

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

### Khi nào dùng gì

- `text`: tên sản phẩm, mô tả, nội dung cần tìm theo từ.
- `keyword`: mã, email, trạng thái, tag, giá trị dùng trong `term`/`terms`, sort, `terms` aggregation.
- Field cần cả hai: multi-field như trên (`name` là `text`, `name.raw` là `keyword`).

Sort/aggregate dùng doc values (lưu cột theo document), không dùng inverted index; `text` không có doc values nên không sort được.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "`term` query trên field `text` có sao không?" — thường không ra kết quả, vì term đã bị lowercase/cắt.
- Ý Senior: tắt dynamic mapping cho index quan trọng (`dynamic: strict`) để chuỗi lạ không tự thành `text` + `keyword` gây phình mapping.
- Đổi analyzer của field đã có dữ liệu bắt buộc reindex.
- **Hiểu lầm thường gặp:** Elasticsearch là database chính — nó là index tìm kiếm, nguồn sự thật vẫn nên ở RDBMS.
