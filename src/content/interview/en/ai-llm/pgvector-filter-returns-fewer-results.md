---
title: "After adding `WHERE tenant_id = ?` to a pgvector query, small tenants get fewer than k results, sometimes 0. Why, and how do you fix it?"
level: senior
access: pro
order: 210
tags: [pgvector, hnsw, iterative-scan, recall]
posts: [rag-postgresql-pgvector]
related: [rag-permission-filtering-in-query, what-is-rag-and-when-pgvector-is-enough, hybrid-search-and-reciprocal-rank-fusion]
---

## Short answer

An approximate index like HNSW takes the `hnsw.ef_search` nearest candidates across the whole table (40 by default), and only then does PostgreSQL apply `WHERE`. A tenant holding 1% of the data rarely has any row among those 40. Quick fix: `SET hnsw.iterative_scan = relaxed_order` (pgvector 0.8.0+); root fix: partial indexes or partitions for big tenants and exact scans after a B-tree filter for small ones.

## Deep dive

### Filtering after the index

The pgvector README gives an example: with `ef_search = 40` and a condition matching 10% of rows, you get only about 4 results on average. `EXPLAIN` still shows `Index Scan using ..._embedding_idx`, so the plan looks "right" while results are missing.

### Three fixes

| Fix | When |
| --- | --- |
| `SET hnsw.iterative_scan = relaxed_order` | turn it on by default; scans further up to `hnsw.max_scan_tuples` (default 20,000). Order may be slightly off; use `strict_order` or wrap in a subquery with `ORDER BY` when it matters |
| Partial index or partition per tenant | a few big tenants, tight filters |
| No vector index, B-tree filter then exact scan | small tenants: tens of thousands of vectors scan in tens of ms |

Raising `hnsw.ef_search` also helps, but slows every query, including big tenants'.

### Check before choosing

- Count vectors **after filtering** per tenant; that number decides whether you need an index at all.
- The operator must match the ops class: a `vector_cosine_ops` index only serves `<=>`; write `<->` and the planner scans the table.
- Add a "queries returning < k results" metric per tenant so you see this on a dashboard instead of through complaints.

## Tips & follow-ups

- Mention the dimension limits: HNSW indexes go up to 2,000 dimensions with `vector`, 4,000 with `halfvec`.
- Follow-up: "Does IVFFlat have this too?" → Yes, it also filters after scanning; `ivfflat.iterative_scan` only supports `relaxed_order`.
- **Common misconception:** an `Index Scan` in `EXPLAIN` means all is well. Using the index is exactly why results are missing.
