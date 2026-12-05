---
title: "Hybrid search: full-text, vectors and reranking"
description: "Keyword search misses synonyms, vector search misses exact codes: combine both branches with Reciprocal Rank Fusion right inside PostgreSQL, rerank the top 50 with a cross-encoder, and measure with recall@k instead of gut feeling."
date: 2026-11-27
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [hybrid-search, full-text-search, vector-search, rrf, rerank, pgvector, postgresql]
coverIcon: "lucide:search"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · **6. Hybrid search** · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  Q["Query"] --> K["Full-text<br/>top 50"]
  Q --> V["Vector<br/>top 50"]
  K --> F["RRF: Σ 1/(60 + rank)"]
  V --> F
  F --> R["Rerank top 30–50"]
  R --> A["Top 5 to the LLM"]
```

- **Full-text** catches exact words, codes and names; **vector** catches synonyms and paraphrases. Each misses exactly where the other is strong.
- The two scores aren't on the same scale; combine by **rank** with **Reciprocal Rank Fusion**, `k = 60`.
- A cross-encoder **reranker** is more accurate but slow: run it only on the 30–50 fused candidates.
- Measure with **recall@k** and **MRR** on real questions; don't tune weights by feel.
- Data already in PostgreSQL: do it in one SQL query; need typo correction and facets: Elasticsearch.

**Read on if:** your RAG bot answers wrongly when users type error codes.
:::

::::sheet
### Two search branches
| | Full-text (keywords) | Vector (semantic) |
| --- | --- | --- |
| Good at | codes, numbers, names, rare words | synonyms, paraphrase, other languages |
| Misses | "waterproof" vs "rain-proof" | "E1042" vs "E1024" |
| PostgreSQL | `tsvector`, `@@`, `ts_rank_cd` | pgvector `<=>` |

### Reciprocal Rank Fusion
Per document: `score = Σ 1 / (k + rank)` over the branches it appears in. `k = 60` is the usual default (Elasticsearch's `rank_constant` defaults to 60). No score normalisation needed.

### Reranking
A cross-encoder reads the (question, document) pair together, more accurate than comparing separate vectors. Run it on 30–50 candidates, with a timeout and a fallback to RRF order.

### Remember
- Fuse by rank, don't add raw scores.
- Filter permissions in **both** branches.
- Measure recall@k before and after every change.
### Interview points
- Why hybrid? → The two branches fail in different places.
- Why RRF? → No common score scale needed, few parameters.
- Where does reranking go? → After fusion, on a few dozen candidates.
### Common mistakes
- Adding `0.5 × bm25 + 0.5 × cosine`.
- Forgetting the tenant filter in the full-text branch.
- Reranking 500 candidates synchronously in the request.
::::

## 1. The problem

A support bot uses vector search. A customer asks about "error E1042", and the bot returns the guide for **E1024** because the two passages mean nearly the same thing. The old keyword search box, meanwhile, finds nothing for "water-resistant jacket" when the product says "waterproof raincoat".

## 2. Key idea

Keyword search compares **characters**; vector search compares **approximate meaning**. An embedding model squeezes a whole passage into one vector, so "E1042" and "E1024" land almost in the same spot. An inverted index doesn't know "water-resistant" and "waterproof" mean the same. They fail in different places, so combining them fixes most of each other's mistakes.

| Query type | Full-text | Vector |
| --- | --- | --- |
| Codes, part numbers, SKUs, function names | good | poor |
| Synonyms, long phrasing | poor | good |
| Vietnamese typed without diacritics | good if stripped at index time | depends on the model |

### 2.1 How to combine?

BM25 or `ts_rank_cd` scores have no upper bound; cosine distance lies in [0, 2]. Adding them lets one side dominate. **RRF** uses only ranks: first in both branches scores 2/61, first in one scores 1/61. Each branch must fetch wide (50) before fusing.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Full-text only | codes, names, logs, short exact queries | users ask in natural sentences |
| Hybrid RRF | the default for RAG and search boxes | there's no eval set, just "to be safe" |
| Hybrid + rerank | the top 5 decides the answer, a few hundred ms are affordable | autocomplete needs under 50 ms |

**Recall@k**: the share of questions with a correct document in the top k. **MRR**: the mean of 1/rank of the first correct document.

## 3. In Java

One SQL query runs both branches as CTEs and fuses them with RRF; filter by tenant in **both** branches.

```java
List<Long> hybridSearch(String tenant, String q, float[] v) {
    return jdbc.sql("""
        WITH kw AS (
          SELECT id, row_number() OVER (ORDER BY ts_rank_cd(tsv, query) DESC) AS r
          FROM chunk, websearch_to_tsquery('simple', f_unaccent(:q)) query
          WHERE tenant_id = :tenant AND tsv @@ query
          ORDER BY r LIMIT 50),
        vec AS (
          SELECT id, row_number() OVER (ORDER BY dist) AS r   -- distance: smaller is closer
          FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
                FROM chunk WHERE tenant_id = :tenant
                ORDER BY dist LIMIT 50) t)                     -- HNSW serves only ASC LIMIT
        SELECT id FROM (
          SELECT id, 1.0 / (60 + r) AS s FROM kw
          UNION ALL SELECT id, 1.0 / (60 + r) FROM vec) u
        GROUP BY id ORDER BY sum(s) DESC LIMIT 30""")
        .param("tenant", tenant).param("q", q).param("v", v)
        .query(Long.class).list();
}
```

The `tsv` column uses the `simple` configuration plus `unaccent` for accent-insensitive search. Elasticsearch's `rrf` retriever does the same job.

::::deep[Reranking: cross-encoders, latency, fallback]
Vector search uses a **bi-encoder**: query and documents are embedded separately. A **cross-encoder** reads the pair in one model pass, so it catches fine-grained relations, at the cost of one pass per candidate.

Options: a provider's rerank API, an open model hosted internally (the bge-reranker family), or an LLM as judge. Rerank only 30–50 candidates; set a timeout, say 300 ms, and fall back to the RRF order. A rerank failure must not fail the request. Measure before adding: how much MRR improves, how much p95 grows.
::::

## 4. Working with AI

**Give the AI:** the hybrid CTE, a `tsvector` column migration, a script computing recall@k and MRR from an eval set, query variants (no diacritics, abbreviations, codes).

**Check in AI-written code:**

- [ ] The vector branch sorts `<=>` **ascending**.
- [ ] Each branch has a wide `LIMIT` (30–100) before fusing.
- [ ] Tenant and permission filters appear in **both** branches.
- [ ] recall@k is reported before and after the change on the same eval set.

## 5. Exercises

### Exercise 1: An AI-written vector branch

The AI wrote this, described as "fetch the 50 most relevant chunks for RRF". Hybrid recall is **lower** than full-text alone.

```sql
vec AS (
  SELECT id, row_number() OVER (ORDER BY dist DESC) AS r
  FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
        FROM chunk WHERE tenant_id = :tenant
        ORDER BY dist DESC LIMIT 50) t)
```

Find the bug.

::::deep[Solution to Exercise 1]
`<=>` returns a **distance**, not a similarity. `DESC` puts the 50 **farthest** chunks on top, and RRF adds them as if relevant: the vector branch only adds noise.

Test: a case where a chunk nearly repeats the question verbatim must rank first in the vector branch. Fix: drop both `DESC`s. Also: an HNSW index only serves `ORDER BY embedding <=> ... ASC LIMIT n`, so the `DESC` version scans the whole table too.
::::

### Exercise 2: Reranking slows everything

After adding reranking, `/search` p95 went from 180 ms to 1.4 s, and 6% of requests time out at the gateway (2 s). Traces: the `rerank` span takes 1.1 s, each request sends 200 candidates, and the provider returns 429 at peak. Diagnose, the 15-minute action, the root fix.

::::deep[Solution to Exercise 2]
200 synchronous candidates are too many: time scales with candidate count, call volume exceeds quota so you get 429s, and retries slow things further.

15 minutes: turn reranking off with a config flag and fall back to the RRF order. Root fix: a 30–50 candidate window, a 300 ms timeout with RRF fallback, a circuit breaker on the rerank API; re-measure MRR to confirm 50 candidates still suffice.
::::

## Summary

- Full-text catches codes and names; vectors catch synonyms.
- Fuse by rank with RRF `k = 60`, each branch fetching wide.
- Filter permissions in both branches.
- Rerank after fusion, a few dozen candidates, with timeout and fallback.
- Measure recall@k and MRR before and after every change.

Read more: [Elasticsearch: analyzers, inverted index and mapping](/en/posts/elasticsearch-indexing-co-ban).

## Useful phrases for interviews

- "Hybrid search fixed both the error-code and the synonym cases."
- "Lexical search is still the best for exact product codes."
- "Reciprocal rank fusion doesn't need the scores on the same scale."
- "We only send the top 50 candidates to the reranker."
- "A cross-encoder is more accurate but runs once per candidate."
- "Recall at 10 went from 68% to 84% with hybrid."
- "Reranking mainly improved mean reciprocal rank."
