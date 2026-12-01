---
title: "What is RAG, and when is pgvector enough instead of a separate vector database?"
level: junior
access: free
order: 120
subtopic: basics
tags: [rag, embedding, pgvector, vector-database]
posts: [rag-postgresql-pgvector]
related: [rag-permission-filtering-in-query, hybrid-search-and-reciprocal-rank-fusion]
quiz:
  question: "Documents and permission tables already live in PostgreSQL, about 2 million chunks. Where do you store vectors for RAG?"
  options:
    - "A separate vector database, since PostgreSQL cannot store vectors"
    - "Put every document in the prompt on each question; no vectors needed"
    - "A separate vector database, since pgvector only suits a few thousand vectors"
    - "pgvector: one transaction, one backup, a direct join to permission tables"
  answer: 3
  why: "pgvector is enough when the source data is in PostgreSQL and you have a few million vectors, and permissions filter via joins in the same DB. A separate vector DB pays off only at hundreds of millions of vectors or when search load slows the main transactions."
---

## Short answer

**RAG** finds **the document chunks closest to the question** and puts them in the prompt, so the LLM **answers from your documents** and **can cite sources**. **pgvector is enough** when the source data already lives in PostgreSQL and you're at **a few million vectors**.

```mermaid
flowchart TD
  D["Documents"] -->|"chunk + embed"| V["pgvector, with permissions"]
  Q["Question"] -->|"embed"| V
  V -->|"k allowed chunks"| P["Prompt + chunks"]
  P --> L["LLM answers<br/>with sources"]
```

**3 points to say:**

1. Two paths: **ingest** (chunks of **200–800 tokens**, **10–20%** overlap, stored with permissions) and **query** (embed the question, fetch k allowed chunks).
2. pgvector's big win is **one transaction, one backup, joins with permission tables**; a **separate vector DB** at **hundreds of millions of vectors** or when search load slows the main workload.
3. Operators: **`<=>` cosine**, `<->` L2, `<#>` negative inner product; quick estimate: 3 million 1,536-dim vectors ≈ **18 GB**.

## 1. What are RAG's two paths?

- **Ingest** (offline): split documents into **200–800-token** chunks overlapping **10–20%**; embed each chunk; store the vector with text, source and permission metadata.
- **Query** (per request): embed the question → fetch the k nearest chunks **within the user's permissions** → add them to the prompt → call the LLM → answer with sources.

## 2. Where do the vectors live?

| Option | Fits when |
|---|---|
| pgvector without an index | Under ~50,000 chunks per tenant, 100% recall needed |
| pgvector + HNSW | 100,000 to a few million chunks, data already in PostgreSQL |
| Dedicated vector DB | Hundreds of millions of vectors, specialised features, a team able to run another system |

- Quick estimate: **3 million 1,536-dimension vectors ≈ 18 GB** raw (4 bytes per dimension).
- pgvector's biggest win: **document and chunk permissions change in the same transaction**; syncing to another system via Kafka always lags.

## 3. Which operators to remember?

```sql
embedding <=> :q   -- cosine distance (= 1 − similarity)
embedding <->  :q  -- L2 distance
embedding <#>  :q  -- negative inner product
```

Spring AI's `similarityThreshold(0.8)` corresponds to **a maximum cosine distance of 0.2**.

## Follow-up questions

- **Changing the embedding model?** Re-embed everything; store the model name next to each vector and never mix two models' vectors.
- **Questions containing error codes?** Vectors handle exact codes poorly; you need hybrid search.
- **Adding `WHERE tenant_id = ?` gives small tenants fewer than k results: why?** HNSW picks `hnsw.ef_search` (40 by default) candidates across the whole table before filtering; turn on `hnsw.iterative_scan` (pgvector 0.8.0+) or split the index by tenant.
- **Trap:** "RAG needs a dedicated vector database." An intermediate step before splitting systems: a PostgreSQL read replica serving search only.

::::deep[Why chunks overlap]
Fixed-length splitting easily cuts an idea in half: half the answer at the end of chunk 7, half at the start of chunk 8, and neither chunk is similar enough to the question. A 10–20% overlap keeps the seam on both sides. Better still, split by structure (headings, paragraphs) before capping the length, and store the parent section heading with each chunk to keep context.
::::

::::deep[Filtering on pgvector drops results: three fixes]
From the pgvector README: with `ef_search = 40` and a condition matching 10% of rows you get ~4 results on average, while `EXPLAIN` still shows an `Index Scan`, so it looks "right".

| Fix | When |
|---|---|
| `SET hnsw.iterative_scan = relaxed_order` | Turn it on by default; it keeps scanning up to `hnsw.max_scan_tuples` (20,000 by default). For exact order use `strict_order` or wrap it in a subquery with `ORDER BY` |
| Partial index or partition per tenant | A few large tenants, selective filters |
| Skip the vector index, filter with a B-tree, then scan exactly | Small tenants: tens of thousands of vectors scan in tens of ms |

Raising `hnsw.ef_search` also helps but slows every query. Also check the operator matches the ops class (a `vector_cosine_ops` index only serves `<=>`), and track "share of queries returning < k results" per tenant. IVFFlat filters after the scan as well (`ivfflat.iterative_scan` only supports `relaxed_order`).
::::
