---
title: "Hybrid search inside PostgreSQL or in Elasticsearch? What drives your decision?"
level: senior
access: pro
order: 520
subtopic: rag-search
tags: [hybrid-search, elasticsearch, postgresql, trade-off]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, llm-reduce-latency-p99, what-is-rag-and-when-pgvector-is-enough]
quiz:
  question: "An internal RAG bot has complex document permissions that must be correct immediately after changes; no facets or search-as-you-type needed. Where do you do hybrid search?"
  options:
    - "PostgreSQL (`tsvector` + pgvector), filtering permissions in the same DB"
    - "Elasticsearch, because PostgreSQL has no real full-text search"
    - "Elasticsearch, because CDC sync keeps permissions correct instantly"
    - "Two separate vector databases, one for each search branch"
  answer: 0
  why: "Complex permissions that must be correct immediately favor PostgreSQL: full-text, pgvector and permission tables in one DB. Elasticsearch via CDC lags by seconds and adds another system to operate."
---

## Short answer

Look at **which search features you need** and **where permissions live**. Internal RAG with complex permissions → **PostgreSQL** (`tsvector` + pgvector); you need **facets, search-as-you-type, typo correction** → **Elasticsearch**.

```mermaid
flowchart TD
  Q["Need facets, suggestions,<br/>typo correction?"] -->|"yes"| E["Elasticsearch,<br/>synced via CDC"]
  Q -->|"no"| G["PostgreSQL:<br/>tsvector + pgvector"]
  E --> M["Decide by measurement:<br/>recall@k, MRR, p95"]
  G --> M
```

**3 points to say:**

1. **PostgreSQL**: full-text + pgvector + one RRF SQL query, **permission filtering in the same transaction**, data is correct immediately.
2. **Elasticsearch** ships fuzzy, facets, search-as-you-type and the `rrf` retriever; the price is **one more system to run** and **a few seconds of lag via CDC**.
3. A second system costs **syncing, backfills, data drift**; choose by **measurements on real questions**, not gut feeling.

## 1. What can PostgreSQL do?

- **Full-text**: the `simple` config + `unaccent` for Vietnamese without diacritics; `unaccent()` **isn't IMMUTABLE**, so wrap it in an IMMUTABLE function before using it in a generated column.
- **`websearch_to_tsquery`** understands `"phrases"`, `-exclusions`, `or`, and doesn't throw on odd input.
- **Vectors**: pgvector HNSW; two branches in two CTEs, merged with `SUM(1.0 / (60 + r))`, tenant filter in both.
- **Short typos**: `pg_trgm`, but it can't replace Elasticsearch's fuzzy queries and analyzers.

## 2. What does Elasticsearch give out of the box?

- **Fuzzy queries**, **aggregations** for facets, **search-as-you-type**, analyzers.
- An **`rrf`** retriever combining `standard` (BM25) with `knn`.

## 3. Which factors decide?

| Factor | Leans PostgreSQL | Leans Elasticsearch |
|---|---|---|
| Features | RAG, no facets | Facets, suggestions, typo tolerance |
| Permissions | Complex, change often | Simple, easy to sync |
| Freshness | Must be correct immediately | A few seconds' lag is fine |
| Operations | Small team | Someone to run the cluster |

Either way, answer with **measurements on real queries** (recall@k, MRR, p95), not gut feel.

## Follow-up questions

- **A shop with 2 million products needing facets and suggestions?** Elasticsearch.
- **Hidden costs of a second system?** Syncing, backfills when mappings change, drift when CDC lags.
- **Trap:** "Search means Elasticsearch." For internal RAG, PostgreSQL is often enough.

::::deep[Wrapping unaccent as an IMMUTABLE function]
```sql
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent', $1) $$;
ALTER TABLE chunk ADD COLUMN tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', f_unaccent(content))) STORED;
CREATE INDEX ON chunk USING gin (tsv);
```
Naming the dictionary explicitly makes the result independent of `search_path`, so declaring it IMMUTABLE is safe. Queries must go through `f_unaccent` too, so "ao mua" matches "áo mưa".
::::
