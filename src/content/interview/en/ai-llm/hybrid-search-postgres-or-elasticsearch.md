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
  wrong:
    - "PostgreSQL has real full-text search: `tsvector`, GIN indexes and ranking with `ts_rank`."
    - "CDC syncs asynchronously, so it lags by seconds; meanwhile a just-revoked permission still finds the document."
    - "The full-text branch is not vector search, and permissions still live in another DB, to be synced to two systems."
---

## Short answer

Look at **which search features you need** and **where permissions live**. Internal RAG with complex permissions → **PostgreSQL**; need **facets, search-as-you-type, typo tolerance** → **Elasticsearch**.

```mermaid
flowchart TD
  Q["Need facets, suggestions,<br/>typo correction?"] -->|"yes"| E["Elasticsearch,<br/>synced via CDC"]
  Q -->|"no"| G["PostgreSQL:<br/>tsvector + pgvector"]
  E --> M["Decide by measurement:<br/>recall@k, MRR, p95"]
  G --> M
```

**3 points to say:**

1. PostgreSQL: filter permissions in the same transaction.
2. Elasticsearch lags a few seconds behind via CDC.
3. Decide with numbers on real questions.

## 1. What can PostgreSQL do?

Like cooking at home: a home kitchen is enough for family meals; a restaurant with a long menu needs a professional kitchen.

- Full-text with `tsvector`, vectors with pgvector.
- RRF merging in one SQL query.
- Permission tables in the same database, correct the moment they change.

## 2. What does Elasticsearch give you out of the box?

| Feature | PostgreSQL | Elasticsearch |
|---|---|---|
| Typo tolerance (fuzzy) | limited | built in |
| Facets, counts per group | hand-written | built in |
| Search-as-you-type | hand-written | built in |
| Operations | no extra system | one more cluster |

## 3. What does a second system cost?

Data sync (CDC), backfills on schema changes, handling drift, and permissions that update a few seconds late.

## Follow-up questions

- **At what scale isn't PostgreSQL enough?** There's no universal number; measure latency and recall on real data.
- **Filtering permissions in Elasticsearch?** Sync permissions into documents or re-filter after fetching.
- **Trap:** "Search means Elasticsearch." Many internal RAG systems run fine on PostgreSQL.
