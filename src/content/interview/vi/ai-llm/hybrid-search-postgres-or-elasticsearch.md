---
title: "Làm tìm kiếm lai ngay trong PostgreSQL hay đưa sang Elasticsearch? Bạn quyết định dựa vào gì?"
level: senior
access: pro
order: 250
tags: [hybrid-search, elasticsearch, postgresql, trade-off]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, hybrid-search-reranker-latency-incident, what-is-rag-and-when-pgvector-is-enough]
---

## Trả lời ngắn

Tôi nhìn vào tính năng tìm kiếm cần có và nơi giữ quyền. RAG nội bộ, vài triệu đoạn, lọc quyền phức tạp trong cùng transaction thì làm trong PostgreSQL bằng `tsvector` cộng pgvector và một câu SQL RRF. Cần sửa lỗi gõ, facet, gợi ý khi đang gõ, analyzer nhiều ngôn ngữ thì Elasticsearch làm sẵn, đổi lại phải vận hành thêm một hệ và chấp nhận dữ liệu trễ vài giây qua CDC.

## Giải thích sâu

### PostgreSQL làm được gì

- Full-text: cấu hình `simple` cộng `unaccent` cho tiếng Việt không dấu; `unaccent()` không IMMUTABLE nên phải bọc thành hàm IMMUTABLE trước khi dùng trong cột generated.
- `websearch_to_tsquery` hiểu `"cụm"`, `-loại trừ`, `or` và không ném lỗi với input lạ.
- Vector: pgvector HNSW. Hai nhánh trong hai CTE, ghép bằng `SUM(1.0 / (60 + r))`, lọc tenant ở cả hai.
- Lỗi gõ ngắn: `pg_trgm`, nhưng không thay được fuzzy query và analyzer của Elasticsearch.

### Elasticsearch làm sẵn gì

Fuzzy query, aggregation cho facet, search-as-you-type, analyzer, retriever `rrf` ghép `standard` (BM25) với `knn`.

### Bảng quyết định

| Yếu tố | Nghiêng về PostgreSQL | Nghiêng về Elasticsearch |
| --- | --- | --- |
| Tính năng | RAG, không facet | facet, gợi ý, sửa lỗi gõ |
| Quyền | phức tạp, đổi thường xuyên | đơn giản, đồng bộ được |
| Độ tươi dữ liệu | phải đúng ngay | trễ vài giây chấp nhận được |
| Vận hành | team nhỏ | có người vận hành cluster |

Hai câu đều phải trả lời bằng số đo trên câu hỏi thật (recall@k, MRR, p95), không bằng cảm giác.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc cái giá ẩn của hệ thứ hai: đồng bộ, backfill khi đổi mapping, lệch dữ liệu khi CDC trễ.
- Nối tiếp: "Shop 2 triệu sản phẩm cần facet và gợi ý?" → Elasticsearch.
- **Hiểu lầm thường gặp:** chọn Elasticsearch vì "tìm kiếm thì phải dùng Elasticsearch" dù chỉ cần RAG nội bộ.
