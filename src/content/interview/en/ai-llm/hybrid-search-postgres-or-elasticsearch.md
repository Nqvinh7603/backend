---
title: "Hybrid search inside PostgreSQL or in Elasticsearch? What drives your decision?"
level: senior
access: pro
order: 250
tags: [hybrid-search, elasticsearch, postgresql, trade-off]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, hybrid-search-reranker-latency-incident, what-is-rag-and-when-pgvector-is-enough]
---

## Short answer

I look at the search features required and where permissions live. Internal RAG with a few million chunks and complex permission filtering in the same transaction goes in PostgreSQL with `tsvector` plus pgvector and one RRF query. If you need typo tolerance, facets, search-as-you-type and multi-language analyzers, Elasticsearch has them out of the box, at the cost of running one more system and accepting data a few seconds behind through CDC.

## Deep dive

### What PostgreSQL can do

- Full-text: the `simple` configuration plus `unaccent` for diacritic-free Vietnamese; `unaccent()` isn't IMMUTABLE, so wrap it in an IMMUTABLE function before using it in a generated column.
- `websearch_to_tsquery` understands `"phrase"`, `-exclude`, `or` and doesn't throw on odd input.
- Vectors: pgvector HNSW. Both branches in two CTEs, fused with `SUM(1.0 / (60 + r))`, tenant filter in both.
- Short typos: `pg_trgm`, but it doesn't replace Elasticsearch's fuzzy queries and analyzers.

### What Elasticsearch gives you

Fuzzy queries, aggregations for facets, search-as-you-type, analyzers, and an `rrf` retriever fusing `standard` (BM25) with `knn`.

### Decision table

| Factor | Leans PostgreSQL | Leans Elasticsearch |
| --- | --- | --- |
| Features | RAG, no facets | facets, suggestions, typo tolerance |
| Permissions | complex, changing often | simple, easy to sync |
| Freshness | must be correct immediately | a few seconds behind is fine |
| Operations | small team | someone can run a cluster |

Either way, answer with measurements on real questions (recall@k, MRR, p95), not gut feeling.

## Tips & follow-ups

- Mention the hidden cost of a second system: syncing, backfills on mapping changes, drift when CDC lags.
- Follow-up: "A shop with 2 million products needing facets and suggestions?" → Elasticsearch.
- **Common misconception:** choosing Elasticsearch because "search means Elasticsearch" when you only need internal RAG.
