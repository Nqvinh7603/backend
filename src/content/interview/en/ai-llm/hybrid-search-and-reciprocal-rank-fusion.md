---
title: "What is hybrid search, and why fuse results with Reciprocal Rank Fusion?"
level: mid
access: free
order: 510
subtopic: rag-search
tags: [hybrid-search, rrf, full-text-search, vector-search]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [llm-reduce-latency-p99, hybrid-search-postgres-or-elasticsearch, what-is-rag-and-when-pgvector-is-enough]
quiz:
  question: "Hybrid search yields BM25 scores (0–25) and cosine scores (0–1). How do you merge the two lists correctly?"
  options:
    - "Add the two scores; the higher total ranks first"
    - "Keep only the vector branch, since it already handles synonyms"
    - "Multiply the scores to reward documents found by both"
    - "RRF by rank: `Σ 1/(k + rank)`, usually `k = 60`"
  answer: 3
  why: "The scores are on different scales, so adding or multiplying lets one side dominate; RRF uses only ranks and needs no normalization. Dropping the full-text branch misses codes, numbers and proper names."
---

## Short answer

**Hybrid search** runs **full-text** and **vector** search in parallel and merges the results, because each misses exactly where the other is strong. The scores **aren't on the same scale**, so you merge by **rank** with **RRF**.

```mermaid
flowchart TD
  Q["Query"] --> F["Full-text: codes, names"]
  Q --> V["Vector: synonyms"]
  F -->|"rank"| R["RRF: Σ 1/(k + rank)"]
  V -->|"rank"| R
  R --> T["Top 10 results"]
```

**3 points to say:**

1. **Full-text** nails **codes, numbers, proper names**; **vector** catches **synonyms** and different phrasings.
2. BM25 and cosine are **on different scales**, so adding scores is wrong: use **RRF** `score = Σ 1 / (k + rank)`, usually **`k = 60`**.
3. Fetch **wide** from each branch, **filter permissions in both branches**, and prove it with **recall@k, MRR**.

## 1. Where does each branch miss?

| Query | Full-text | Vector |
|---|---|---|
| "error E1042" | Exact match | E1024 is close in meaning, easy to confuse |
| "waterproof jacket" | "rain coat that doesn't let water through" lacks the word | Finds it |

- An embedding compresses a whole chunk into one vector: **two codes differing by two characters** sit almost in the same spot.
- An inverted index knows only which words a document contains, **not synonyms**.

## 2. Why not add the scores?

- `ts_rank_cd` or BM25 **have no upper bound** and vary with document length; cosine distance lies in **[0, 2]**.
- A weighted sum of the two lets **one side dominate**.
- RRF uses only ranks: first in both branches scores **2/61**, first in one branch **1/61**. No normalisation, few parameters.

## 3. Doing it properly?

- Fetch **wide in each branch (30–100)** before merging; with 5 each, RRF has nothing to merge.
- **Filter permissions in both branches**.
- Elasticsearch has an **`rrf`** retriever with `rank_constant` defaulting to 60; in PostgreSQL write two CTEs and `SUM(1.0 / (60 + r))`.
- Measure **recall@k** and **MRR** on real queries before and after.

## Follow-up questions

- **Where does `k = 60` come from?** The original paper (Cormack et al., 2009); it's also Elasticsearch's default.
- **Want to favour one branch?** Weighted RRF, tuned on the evaluation set.
- **Trap:** "`0.5 × bm25 + 0.5 × cosine` is enough." Without normalisation that's picking one branch at random.

::::deep[RRF in one PostgreSQL query]
```sql
WITH ft AS (SELECT id, row_number() OVER (ORDER BY ts_rank_cd(tsv, q) DESC) r
            FROM chunk, websearch_to_tsquery('simple', :q) q
            WHERE tsv @@ q AND tenant_id = :t LIMIT 50),
     vec AS (SELECT id, row_number() OVER (ORDER BY embedding <=> :v) r
             FROM chunk WHERE tenant_id = :t ORDER BY embedding <=> :v LIMIT 50)
SELECT id, SUM(1.0 / (60 + r)) AS score
FROM (SELECT * FROM ft UNION ALL SELECT * FROM vec) x
GROUP BY id ORDER BY score DESC LIMIT 10;
```
A document found by one branch still scores; one found by both gets the sum.
::::
