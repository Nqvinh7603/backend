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

**Hybrid search** runs **full-text** and **vector** search side by side, then merges the results. The two scores are **on different scales**, so merge by **rank** with **RRF**.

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

## 1. Where does each branch miss?

Like finding a library book: ask for the exact call number and the catalogue finds it at once; ask for "a book on cooking pho" and only a librarian who gets your meaning can help.

| Query | Full-text | Vector |
|---|---|---|
| "error ERR-4021" | hits | often misses |
| "can't log in" vs a doc saying "authentication failure" | misses | hits |

## 2. Why not add the scores?

BM25 can be 0–25, cosine only 0–1; adding them lets one side dominate. RRF uses only **ranks**, so no normalization is needed:

```sql
-- fts, vec: two CTEs, each the top 50 (id, rank) of one branch
SELECT id, SUM(1.0 / (60 + rank)) AS score
FROM (SELECT id, rank FROM fts UNION ALL SELECT id, rank FROM vec) t
GROUP BY id ORDER BY score DESC LIMIT 10;
```

## 3. How do you do it right?

- Each branch fetches wide (top 50) before cutting.
- Filter permissions in **both** branches.
- Prove it with numbers: recall@k, MRR on real questions.

## Follow-up questions

- **Where does `k = 60` come from?** The common value from the original paper, softening the weight of the very top ranks.
- **Need a reranker?** You can add one after RRF on a small top set if the numbers show a gain.
- **Trap:** "With vectors you can drop full-text." You lose exact matches on codes, numbers and names.
