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
  wrong:
    - "The pgvector extension adds a `vector` type and HNSW and IVFFlat indexes right inside PostgreSQL."
    - "2 million chunks are far beyond any model's context window, and every question would pay for all those tokens."
    - "With an HNSW index pgvector handles a few million vectors well; 2 million chunks is within range."
---

## Short answer

**RAG** finds **the document chunks closest to the question** and puts them in the prompt, so the model **answers from your documents**. **pgvector is enough** when data already lives in PostgreSQL, at **a few million vectors**.

```mermaid
flowchart TD
  D["Documents"] -->|"chunk + embed"| V["pgvector, with permissions"]
  Q["Question"] -->|"embed"| V
  V -->|"k allowed chunks"| P["Prompt + chunks"]
  P --> L["LLM answers<br/>with sources"]
```

**3 points to say:**

1. Chunks of 200–800 tokens, stored with permissions.
2. pgvector: one transaction, joins with permission tables.
3. A separate vector DB at hundreds of millions of vectors.

## 1. What are RAG's two paths?

Like an open-book exam: before the exam you bookmark passages (ingest); during it you turn to the relevant passages before writing your answer (query).

- **Ingest**: split documents into 200–800-token chunks overlapping 10–20%, embed them, store with permissions.
- **Query**: embed the question, take the k nearest chunks within the user's permissions, put them in the prompt.

## 2. Where do you store vectors?

| | pgvector | Separate vector DB |
|---|---|---|
| Fits | source data in PostgreSQL, a few million vectors | hundreds of millions of vectors |
| Permission filtering | joins in the same DB | permissions must be synced over |
| Operations | one backup, one transaction | one more system |

## 3. Operators and sizes to remember?

```sql
SELECT id FROM chunk ORDER BY embedding <=> :q LIMIT 8;   -- <=> is cosine distance
```

Rule of thumb: 3 million 1,536-dimension vectors × 4 bytes ≈ 18 GB of raw data, before the HNSW index.

## Follow-up questions

- **Other operators?** `<->` is L2 distance, `<#>` negative inner product.
- **When is a separate vector DB worth it?** When search load slows the main transactions, or data is very large.
- **Trap:** "RAG needs a dedicated vector database." pgvector is enough for many systems.
