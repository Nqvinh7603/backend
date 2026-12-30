---
title: "Hybrid search: full-text, vectors and reranking"
description: "A customer asks about error E1042 and the bot explains E1024. Searching by meaning and searching by keyword are each blind in their own way. Combining them in one SQL query helps a lot, and here is when a rerank step is worth adding."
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
Keyword search finds exact codes and names but doesn't understand synonyms; vector search is the other way round. Run both, take 50 results from each, and merge them by rank with Reciprocal Rank Fusion. Leave reranking for later, once a set of test questions shows it is worth a few hundred extra milliseconds.
:::

::::sheet
### Full-text search and vector search compared
| | Full-text (keywords) | Vector (semantic) |
| --- | --- | --- |
| Good at | codes, numbers, names, rare words | synonyms, paraphrase, other languages |
| Gets wrong | misses "rain-proof" for "waterproof" | confuses "E1042" with "E1024" |
| PostgreSQL | `tsvector`, `@@`, `ts_rank_cd` | pgvector `<=>` |

### Merging results with Reciprocal Rank Fusion
**Reciprocal Rank Fusion** adds `1 / (k + rank)` for each branch a document appears in, so scores don't need a common scale. The usual value is `k = 60`.

### Reranking with a cross-encoder
A **cross-encoder** reads the question together with each document, so it is more accurate than comparing two vectors. Run it on 30–50 candidates only, and use the RRF order if it times out.

### Remember
- Merge by rank; don't add raw scores.
- Filter permissions in both branches.
- Measure recall@k before and after every change.
### Interview points
- Why hybrid search? → Full-text misses synonyms, vectors confuse codes.
- Why use RRF? → The two scores don't need a common scale.
- Where does reranking go? → After merging, on a few dozen candidates.
### Common mistakes
- Adding `0.5 × bm25 + 0.5 × cosine` although the scales differ.
- Forgetting the tenant filter in the full-text branch.
- Reranking 500 candidates synchronously in the request.
::::

A customer writes: "The machine shows error E1042." The support bot searches by vector and replies with instructions for error E1024, clearly written and completely wrong. In the same week, the shop's keyword search finds nothing for "waterproof jacket", although the warehouse is full of "rain-proof coats".

## Vector search confuses codes, full-text search misses synonyms

**Vectors understand meaning but confuse codes. Keywords get codes right but miss synonyms. So search every question both ways.**

| | Vector | Keyword (full-text) |
| --- | --- | --- |
| How it works | Compresses a passage into numbers that stand for its meaning | Compares words |
| E1042 and E1024 | Side by side, easy to confuse | Never confused |
| "Waterproof" and "rain-proof" | Close in meaning | Doesn't know they are the same |

This is called hybrid search. Vietnamese typed without accents works well in the keyword branch, provided accents were removed when the text was indexed.

## Merging results with Reciprocal Rank Fusion

**Merge the two lists by rank and don't add the scores, because the two kinds of score aren't on the same scale.**

```mermaid
flowchart LR
  Q["Query"] --> K["Full-text<br/>top 50"]
  Q --> V["Vector<br/>top 50"]
  K --> F["RRF: Σ 1/(60 + rank)"]
  V --> F
  F --> R["Rerank top 30–50"]
  R --> A["Top 5 to the LLM"]
```

A keyword score has no upper limit, while cosine distance runs from 0 to 2. Add them directly and the side with larger scores outweighs the other. Reciprocal Rank Fusion keeps only the ranks, and each list gives 1/(60 + rank):

- First in both lists: 2/61. First in one list: 1/61.
- The 60 is the usual value and rarely needs tuning.

With data in PostgreSQL, both branches fit in one SQL query:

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

- `tenant_id` must be in both branches; forget one and you leak another customer's data.
- The vector branch asks for 50 rows, but an HNSW index looks at only about 40 candidates by default (`hnsw.ef_search`). pgvector 1.0 keeps scanning; on older versions set `ef_search` to 100.
- For typo correction or result counts per filter, Elasticsearch fits better, and it has `rrf` built in.

## Reranking the top 30 to 50 results with a cross-encoder

**Reranking reorders the first few dozen results more accurately, at the cost of a few hundred extra milliseconds per search.**

The reranking model (a cross-encoder) reads the question together with each document, so it is more accurate than comparing two lists of numbers, but it runs once per document.

| Situation | Rerank? |
| --- | --- |
| The top 5 decide the answer, and users can wait a little | Yes, on the first 30 to 50 rows |
| Suggestions while typing | No, they have to be faster than that |

Set a timeout of about 300 ms, and fall back to the previous order on a timeout or error.

## Measuring recall@k and MRR with 50 real questions

**You need about 50 real questions with their right documents to know which change makes results better.**

| Measure | What it says | Which step improves it |
| --- | --- | --- |
| Recall@k | The share of questions whose right document is in the first k results | Merging the two branches |
| MRR | How high the right document sits: rank 1 scores 1, rank 2 a half, then the average | Reranking |

Reranking only moves the right document higher, so recall@5 may go up too. If recall@50 is low, a reranker won't help, because the right document isn't among the candidates.

## Exercises

### Exercise 1: Recall drops after merging the vector branch

AI wrote this vector branch, described as "take the 50 most relevant passages for RRF". Measurements show lower recall after merging than with full-text alone. Why?

```sql
vec AS (
  SELECT id, row_number() OVER (ORDER BY dist DESC) AS r
  FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
        FROM chunk WHERE tenant_id = :tenant
        ORDER BY dist DESC LIMIT 50) t)
```

::::deep[Solution for Exercise 1]
`<=>` returns a distance, where smaller means closer. Sorting `DESC` takes the 50 passages furthest from the question, and RRF then gives them points as if they were relevant. The vector branch only adds irrelevant results.

An HNSW index also only serves ascending order with a `LIMIT`, so this version scans the whole table too.

Fix it by removing both `DESC`s. To keep it from coming back, add a test: a passage that nearly copies the question must rank first in the vector branch.
::::

### Exercise 2: Reranking pushes /search p95 to 1.4 seconds

After reranking was added, `/search` p95 went from 180 ms to 1.4 seconds, and 6% of requests hit the gateway's 2-second limit. The trace shows a 1.1-second `rerank` span, each request sends 200 candidates, and the vendor returns 429 at peak hours. What do you do now, and what is the real fix?

::::deep[Solution for Exercise 2]
200 candidates is too many. The time grows with the number of candidates, and the volume hits the vendor's limit, so you get 429s and the retries make it slower still.

Now: turn reranking off with its configuration flag and use the RRF order.

The real fix: send only 30 to 50 candidates, time out at 300 ms and fall back to the RRF order, and put a circuit breaker on the rerank API. Measure MRR again to be sure 50 candidates are enough.
::::

## Useful phrases for interviews

- "Hybrid search fixed both the error-code and the synonym cases."
- "Lexical search is still the best for exact product codes."
- "Reciprocal rank fusion doesn't need the scores on the same scale."
- "We only send the top 50 candidates to the reranker."
- "A cross-encoder is more accurate but runs once per candidate."
- "Recall at 10 went from 68% to 84% with hybrid."
- "Reranking mainly improved mean reciprocal rank."
