---
title: "What is hybrid search, and why fuse results with Reciprocal Rank Fusion?"
level: mid
access: free
order: 230
tags: [hybrid-search, rrf, full-text-search, vector-search]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-reranker-latency-incident, hybrid-search-postgres-or-elasticsearch, what-is-rag-and-when-pgvector-is-enough]
---

## Short answer

Hybrid search runs full-text and vector search in parallel and combines the results. Full-text catches exact codes, numbers and names; vectors catch synonyms and paraphrases; each misses exactly where the other is good. The two scores aren't on the same scale, so fuse by rank with RRF: `score = Σ 1 / (k + rank)`, with `k = 60` as the usual value.

## Deep dive

### Where each branch fails

| Question | Full-text | Vector |
| --- | --- | --- |
| "error E1042" | exact match | E1024 is close in meaning, easy to confuse |
| "waterproof coat" | no word "waterproof" in "rain-proof jacket" | finds it |

An embedding model squeezes a whole passage into one vector, so two codes differing by two characters land in almost the same spot. An inverted index only knows which words a document contains, not synonyms.

### Why not add scores

`ts_rank_cd` or BM25 have no upper bound and vary with document length; cosine distance lies in [0, 2]. A weighted sum lets one side dominate. RRF only uses ranks: a document first in both branches gets 2/61, first in one gets 1/61. No normalisation, few parameters.

### Doing it right

- Each branch retrieves wide (30-100) before fusing; with 5 per branch RRF has nothing to fuse.
- Filter permissions in **both** branches.
- Elasticsearch has an `rrf` retriever with `rank_constant` defaulting to 60; in PostgreSQL write two CTEs and `SUM(1.0 / (60 + r))`.
- Measure recall@k and MRR on real questions before and after.

## Tips & follow-ups

- Cite where `k = 60` comes from: the original paper (Cormack et al., 2009), also Elasticsearch's default.
- Follow-up: "Want to favour one branch?" → weighted RRF, tuned on an eval set.
- **Common misconception:** `0.5 × bm25 + 0.5 × cosine` is fine. Without normalisation it just picks one branch at random.
