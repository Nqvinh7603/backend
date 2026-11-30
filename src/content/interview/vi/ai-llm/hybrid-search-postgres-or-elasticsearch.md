---
title: "Làm tìm kiếm lai ngay trong PostgreSQL hay đưa sang Elasticsearch? Bạn quyết định dựa vào gì?"
level: senior
access: pro
order: 430
subtopic: rag-search
tags: [hybrid-search, elasticsearch, postgresql, trade-off]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, llm-reduce-latency-p99, what-is-rag-and-when-pgvector-is-enough]
---

## Trả lời ngắn

Nhìn vào **tính năng tìm kiếm cần có** và **nơi giữ quyền**. RAG nội bộ, vài triệu đoạn, **lọc quyền phức tạp trong cùng transaction** → **PostgreSQL** bằng `tsvector` + pgvector và một câu SQL RRF. Cần **sửa lỗi gõ, facet, gợi ý khi gõ, analyzer nhiều ngôn ngữ** → **Elasticsearch** làm sẵn, đổi lại vận hành thêm một hệ và chấp nhận **dữ liệu trễ vài giây qua CDC**.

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

## Tóm tắt

- RAG nội bộ, quyền phức tạp: PostgreSQL + pgvector.
- Facet, gợi ý, sửa lỗi gõ: Elasticsearch.
- Hệ thứ hai tốn đồng bộ, backfill, lệch dữ liệu.
- Quyết định bằng số đo trên câu hỏi thật.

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
