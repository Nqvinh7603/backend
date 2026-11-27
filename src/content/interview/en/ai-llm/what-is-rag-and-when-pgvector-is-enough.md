---
title: "What is RAG, and when is pgvector enough instead of a separate vector database?"
level: mid
access: free
order: 220
tags: [rag, embedding, pgvector, vector-database]
posts: [rag-postgresql-pgvector]
related: [rag-permission-filtering-in-query, pgvector-filter-returns-fewer-results, hybrid-search-and-reciprocal-rank-fusion]
---

## Short answer

RAG (retrieval-augmented generation) finds the document chunks closest to the question and puts them in the prompt, so the LLM answers from your documents and can cite sources. pgvector is enough when the source data is already in PostgreSQL and you have a few million vectors: one transaction, one backup, joins with permission tables. A separate vector database fits at hundreds of millions of vectors or when search load slows the main transactions.

## Deep dive

### RAG's two paths

- **Ingest** (offline): split documents into 200-800 token chunks with 10-20% overlap; embed each chunk; store the vector with text, source and permission metadata.
- **Ask** (per request): embed the question, take the k nearest chunks within the user's permissions, put them in the prompt, call the LLM, answer with sources.

### Where to keep the vectors

| Option | Fits when |
| --- | --- |
| pgvector without an index | each tenant under about 50,000 chunks, 100% recall needed |
| pgvector + HNSW | 100,000 to a few million chunks, data already in PostgreSQL |
| Separate vector DB | hundreds of millions of vectors, specialised features, a team that can run one more system |

Quick estimate: 3 million 1,536-dimension vectors are about 18 GB raw (4 bytes per dimension). pgvector's biggest win is changing a document's permissions and its chunks' permissions in one transaction; syncing to another system through Kafka always has lag.

### Operators to remember

`<=>` cosine distance, `<->` L2, `<#>` negative inner product. Cosine distance is 1 minus similarity, so Spring AI's `similarityThreshold(0.8)` corresponds to a maximum distance of 0.2.

## Tips & follow-ups

- Mention: changing the embedding model means re-embedding everything; store the model name next to the vector and never mix vectors from two models.
- Follow-up: "What about questions with error codes?" → vectors retrieve exact codes poorly; you need hybrid search.
- A middle step before splitting systems: a PostgreSQL read replica that serves only search.
