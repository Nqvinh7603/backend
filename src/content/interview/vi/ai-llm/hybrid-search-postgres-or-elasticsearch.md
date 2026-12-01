---
title: "Làm tìm kiếm lai ngay trong PostgreSQL hay đưa sang Elasticsearch? Bạn quyết định dựa vào gì?"
level: senior
access: pro
order: 520
subtopic: rag-search
tags: [hybrid-search, elasticsearch, postgresql, trade-off]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, llm-reduce-latency-p99, what-is-rag-and-when-pgvector-is-enough]
quiz:
  question: "Bot RAG nội bộ, quyền tài liệu phức tạp và phải đúng ngay khi đổi; không cần facet hay gợi ý khi gõ. Làm tìm kiếm lai ở đâu?"
  options:
    - "PostgreSQL (`tsvector` + pgvector), lọc quyền trong cùng DB"
    - "Elasticsearch, vì PostgreSQL không có full-text search thật sự"
    - "Elasticsearch, vì đồng bộ qua CDC giữ quyền đúng tức thì"
    - "Hai vector database riêng, mỗi nhánh tìm kiếm một cái"
  answer: 0
  why: "Quyền phức tạp và cần đúng ngay thì PostgreSQL hợp: full-text, pgvector và bảng quyền trong cùng một DB. Elasticsearch qua CDC trễ vài giây và thêm một hệ phải vận hành."
---

## Trả lời ngắn

Nhìn vào **tính năng tìm kiếm cần có** và **nơi giữ quyền**. RAG nội bộ, quyền phức tạp → **PostgreSQL** (`tsvector` + pgvector); cần **facet, gợi ý khi gõ, sửa lỗi gõ** → **Elasticsearch**.

```mermaid
flowchart TD
  Q["Cần facet, gợi ý,<br/>sửa lỗi gõ?"] -->|"có"| E["Elasticsearch,<br/>đồng bộ qua CDC"]
  Q -->|"không"| G["PostgreSQL:<br/>tsvector + pgvector"]
  E --> M["Quyết bằng số đo:<br/>recall@k, MRR, p95"]
  G --> M
```

**3 ý phải nói:**

1. **PostgreSQL**: full-text + pgvector + một câu SQL RRF, **lọc quyền trong cùng transaction**, dữ liệu đúng ngay.
2. **Elasticsearch** làm sẵn fuzzy, facet, search-as-you-type, retriever `rrf`; đổi lại **thêm một hệ vận hành** và **trễ vài giây qua CDC**.
3. Hệ thứ hai tốn **đồng bộ, backfill, lệch dữ liệu**; chọn bằng **số đo trên câu hỏi thật**, không bằng cảm giác.

## 1. PostgreSQL làm được gì?

- **Full-text**: cấu hình `simple` + `unaccent` cho tiếng Việt không dấu; `unaccent()` **không IMMUTABLE** nên phải bọc thành hàm IMMUTABLE trước khi dùng trong cột generated.
- **`websearch_to_tsquery`** hiểu `"cụm"`, `-loại trừ`, `or`, và không ném lỗi với input lạ.
- **Vector**: pgvector HNSW; hai nhánh trong hai CTE, ghép bằng `SUM(1.0 / (60 + r))`, lọc tenant ở cả hai.
- **Lỗi gõ ngắn**: `pg_trgm`, nhưng không thay được fuzzy query và analyzer của Elasticsearch.

## 2. Elasticsearch làm sẵn gì?

- **Fuzzy query**, **aggregation** cho facet, **search-as-you-type**, analyzer.
- Retriever **`rrf`** ghép `standard` (BM25) với `knn`.

## 3. Quyết định theo yếu tố nào?

| Yếu tố | Nghiêng về PostgreSQL | Nghiêng về Elasticsearch |
|---|---|---|
| Tính năng | RAG, không facet | Facet, gợi ý, sửa lỗi gõ |
| Quyền | Phức tạp, đổi thường xuyên | Đơn giản, đồng bộ được |
| Độ tươi dữ liệu | Phải đúng ngay | Trễ vài giây chấp nhận được |
| Vận hành | Team nhỏ | Có người vận hành cluster |

Cả hai đều phải trả lời bằng **số đo trên câu hỏi thật** (recall@k, MRR, p95), không bằng cảm giác.

## Câu hỏi nối tiếp

- **Shop 2 triệu sản phẩm cần facet và gợi ý?** Elasticsearch.
- **Cái giá ẩn của hệ thứ hai?** Đồng bộ, backfill khi đổi mapping, lệch dữ liệu khi CDC trễ.
- **Bẫy:** "Tìm kiếm thì phải dùng Elasticsearch." Chỉ cần RAG nội bộ thì PostgreSQL thường đủ.

::::deep[Bọc unaccent thành hàm IMMUTABLE]
```sql
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent', $1) $$;
ALTER TABLE chunk ADD COLUMN tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', f_unaccent(content))) STORED;
CREATE INDEX ON chunk USING gin (tsv);
```
Truyền tên dictionary tường minh giúp kết quả không phụ thuộc `search_path`, nên khai báo IMMUTABLE là an toàn. Câu hỏi cũng phải đi qua `f_unaccent` để "ao mua" khớp "áo mưa".
::::
