---
title: "What is hybrid search, and why fuse results with Reciprocal Rank Fusion?"
level: mid
access: pro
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
  why: "The scores are on different scales, so adding lets BM25 dominate, and multiplying gives 0 to a document found by one branch only; RRF uses only ranks and needs no normalization. Dropping the full-text branch misses codes, numbers and proper names."
  wrong:
    - "BM25 goes up to 25 while cosine tops out at 1, so the sum is decided almost entirely by BM25."
    - "Vectors capture meaning but often miss error codes, numbers and proper names; full-text is what finds those."
    - "A document found by only one branch gets a score of 0 and drops out, yet hybrid search needs to keep those too."
---

## Short answer

Run full-text and vector search side by side, then merge the two lists. Their scores are on different scales, so RRF drops the scores and adds up ranks.

```mermaid
flowchart TD
  Q["Query"] --> F["Full-text: codes, names"]
  Q --> V["Vector: synonyms"]
  F -->|"rank"| R["RRF: Σ 1/(k + rank)"]
  V -->|"rank"| R
  R --> T["Top 10 results"]
```

**3 points to say:**

1. Full-text catches codes, numbers, proper names.
2. Vectors catch synonyms and rephrasing.
3. RRF: score = sum of 1 / (60 + rank).

## 1. Full-text finds error codes, vectors find synonyms

Type `ERR-4021` and full-text goes straight to the document containing that string. Vectors often miss it, because an embedding records the general meaning of a passage and an error code carries almost none.

Type "can't log in" when the document says "authentication failure" and it goes the other way. The two share no words, so full-text misses, while vectors see them as close. Users type both kinds.

## 2. RRF combines ranks, not scores

Say BM25 gives scores up to 25, while cosine tops out at 1. Add them and BM25 decides nearly everything. RRF only looks at where a document stands in each branch:

```sql
-- fts, vec: two CTEs, each the top 50 (id, rank) of one branch
SELECT id, SUM(1.0 / (60 + rank)) AS score
FROM (SELECT id, rank FROM fts UNION ALL SELECT id, rank FROM vec) t
GROUP BY id ORDER BY score DESC LIMIT 10;
```

A document ranked 5th in both branches gets 2/65, about 0.031. One ranked first in one branch and absent from the other gets 1/61, about 0.016. Being found by both sides moves a document up, and one-sided results still keep a place.

## 3. Filter permissions and measure recall@k

Let each branch fetch wide, around the top 50, before cutting to 10. The permission filter has to be in both branches; leave it out of one and documents leak. Then measure recall@k and MRR on real questions, against running one branch alone.

## Follow-up questions

- **Where does 60 come from?** The original RRF paper. It keeps ranks 1 and 2 close together, so one branch can't decide the result alone.
- **Do you need a reranker?** Add one after RRF for the first few dozen results, if measurements show a real gain.
- **Trap:** Dropping full-text once you have vectors. A user who pastes an order number or error code into the search box may well not find the document.
