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

An approximate index like **HNSW takes the `hnsw.ef_search` nearest candidates across the whole table** (default **40**), **then** PostgreSQL applies the `WHERE`. A tenant holding 1% of the data rarely has any row among those 40. Quick fix: **`SET hnsw.iterative_scan = relaxed_order`** (pgvector **0.8.0+**); root fix: **partial indexes or partitions** for large tenants and **exact scans after a B-tree filter** for small ones.

## 1. Why are results missing?

- Filtering happens **after** the index picked its candidates.
- The pgvector README: with `ef_search = 40` and a condition matching **10%** of rows, you get only **~4 results** on average.
- `EXPLAIN` still reports `Index Scan using ..._embedding_idx`: the plan looks "right" while results are missing.

## 2. Three fixes?

| Fix | When |
|---|---|
| `SET hnsw.iterative_scan = relaxed_order` | On by default; scans further up to `hnsw.max_scan_tuples` (default 20,000). Order may be slightly off; for exact order use `strict_order` or wrap in a re-sorting subquery |
| Partial index or partition per tenant | A few large tenants, selective filters |
| Skip the vector index, B-tree filter then exact scan | Small tenants: tens of thousands of vectors scan in tens of ms |

Raising `hnsw.ef_search` also helps but makes **every query slower**, including large tenants'.

## 3. What do you check before choosing?

- Count vectors **after filtering** per tenant: that number decides whether you need an index.
- **Operators must match the ops class**: a `vector_cosine_ops` index serves only `<=>`; writing `<->` makes the planner scan the whole table.
- A metric for **"share of queries returning < k results"** per tenant, so you see it on a dashboard instead of in complaints.

## Summary

- HNSW picks ef_search candidates then filters: selective filters lose results.
- Quick: iterative scan (0.8.0+).
- Root: partial indexes/partitions for big tenants, exact scans for small ones.
- Operators must match the ops class.

## Follow-up questions

- **Does IVFFlat have the same issue?** Yes, it also filters after scanning; `ivfflat.iterative_scan` supports only `relaxed_order`.
- **Dimension limits?** HNSW supports up to **2,000 dimensions** with `vector`, **4,000** with `halfvec`.
- **Trap:** "`Index Scan` in `EXPLAIN` means all is well." The index being used is exactly why results are missing.

::::deep[Wrapping a subquery to keep exact order with relaxed_order]
```sql
SET hnsw.iterative_scan = relaxed_order;
SELECT * FROM (
  SELECT id, content, embedding <=> :v AS d
  FROM chunk WHERE tenant_id = :t
  ORDER BY embedding <=> :v LIMIT 40
) s ORDER BY d LIMIT 10;
```
`relaxed_order` can return rows slightly out of order because it scans in batches; the subquery over-fetches and re-sorts by the computed distance, giving correct order while staying faster than `strict_order`.
::::
