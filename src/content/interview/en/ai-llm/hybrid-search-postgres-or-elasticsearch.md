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

Internal RAG with complex permissions stays in PostgreSQL. Facets, search-as-you-type and typo tolerance call for Elasticsearch.

```mermaid
flowchart TD
  Q["Need facets, suggestions,<br/>typo correction?"] -->|"yes"| E["Elasticsearch,<br/>synced via CDC"]
  Q -->|"no"| G["PostgreSQL:<br/>tsvector + pgvector"]
  E --> M["Decide by measurement:<br/>recall@k, MRR, p95"]
  G --> M
```

**3 points to say:**

1. PostgreSQL filters permissions inside the query.
2. Elasticsearch gets data through CDC, seconds late.
3. Decide with measurements on real questions.

## 1. PostgreSQL filters permissions inside the query

An employee changes department, an admin revokes their access to payroll documents, and a few seconds later they ask the bot about salaries. If the search runs in PostgreSQL, the query joins the permission table and sees the change as soon as that transaction commits.

If it runs in Elasticsearch, the change is still travelling through CDC, and for those few seconds the payroll documents still show up. For an internal bot like this, choose PostgreSQL: `tsvector` handles full-text, pgvector handles vectors, and one SQL query merges the two lists with RRF.

## 2. Elasticsearch has built-in facets, suggestions and typo correction

A shop is a different case. Typing "ipohne" must still find iPhones, suggestions appear after three letters, and the left column counts phones by brand. Elasticsearch has all three built in. PostgreSQL has `pg_trgm` for moderate typo matching, but you write facets and suggestions yourself. If you need these, Elasticsearch is worth its cost.

## 3. The cost of running an extra Elasticsearch cluster

- Running and watching the CDC sync.
- Reloading data when the mapping changes.
- Finding and fixing places where the two sides differ.
- Copying permissions into each document, and living with the delay.

## Follow-up questions

- **How many documents are too many for PostgreSQL?** There is no universal number. Measure p95 and recall@k on your own data, then decide.
- **How do you filter permissions in Elasticsearch?** Put them in the document and filter at search time, then check against the database before returning results.
- **Trap:** Setting up Elasticsearch on day one because search is supposed to need it. A small team takes on a cluster and a sync pipeline before anyone uses facets or suggestions.
