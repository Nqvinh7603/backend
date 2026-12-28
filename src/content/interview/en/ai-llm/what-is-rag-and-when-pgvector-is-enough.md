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

RAG finds the document chunks closest to the question and puts them in the prompt, so the model answers from your documents. If your data is already in PostgreSQL and you have a few million vectors, pgvector is enough.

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

## 1. How RAG loads and searches documents

An employee asks the bot, "Can I carry unused leave into next year?" The answer is in an internal handbook the model has never seen, so it will guess.

The handbook therefore has to be loaded beforehand: cut into chunks of 200–800 tokens, overlapping 10–20% so ideas aren't split, each chunk turned into a vector (an embedding) and stored with its permissions. When a question arrives, the app turns it into a vector too and takes the nearest chunks:

```sql
SELECT id FROM chunk ORDER BY embedding <=> :q LIMIT 8;   -- <=> is cosine distance
```

The real query adds a `WHERE` to filter by permission.

## 2. When you need a separate vector DB instead of pgvector

With documents, permissions and vectors in one database, you change them in one transaction, filter permissions with a join and take one backup. With an HNSW index, pgvector runs well at a few million vectors, so start there.

A separate vector DB is one more system to operate, and permissions have to be synced to it. It is worth it at hundreds of millions of vectors, or when searches slow down your main transactions.

## 3. Estimate vector storage size

A vector with 1,536 dimensions at 4 bytes each takes about 6 KB. Three million of them come to about 18 GB, before the HNSW index.

## Follow-up questions

- **What other operators does pgvector have?** `<->` is L2 distance, `<#>` is negative inner product.
- **Does RAG stop the model making things up?** It only reduces it. Wrong chunks still give wrong answers, so show the sources for readers to check.
- **Trap:** Setting up a separate vector DB from day one because RAG seems to require it. While the permission sync lags, someone whose access was just revoked can still find the document.
