---
title: "Hybrid search: full-text, vectors and reranking"
description: "Keyword search misses synonyms, vector search misses exact codes: combine both branches with Reciprocal Rank Fusion right inside PostgreSQL, rerank the top 50 with a cross-encoder, and measure with recall@k instead of gut feeling."
date: 2026-11-27
area: database
level: senior
kind: concept
series: backend-advanced
tags: [hybrid-search, full-text-search, vector-search, rrf, rerank, pgvector, postgresql]
coverIcon: "lucide:search"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · **6. Hybrid search** · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  Q["Question"] --> K["Full-text<br/>top 50"]
  Q --> V["Vector<br/>top 50"]
  K --> F["RRF: Σ 1/(60 + rank)"]
  V --> F
  F --> R["Rerank top 50<br/>cross-encoder"]
  R --> T["Top 5"]
```

- Full-text catches exact words, codes and names; vectors catch synonyms and paraphrases. Each misses exactly where the other is good.
- The two scores aren't on the same scale; combine by **rank** with Reciprocal Rank Fusion, `k = 60`.
- A cross-encoder reranker is more accurate but slow: run it only on the 30–50 fused candidates.
- Measure with recall@k and MRR on real questions; don't tune weights by feel.
- If the data is already in PostgreSQL, do it all in one SQL query; for typo tolerance, facets and many languages, use Elasticsearch.

**Read on if:** your RAG bot answers wrongly when users type error or product codes, or your search box can't find "rain jacket" for "waterproof coat".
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

## 1. The real problem

The support bot uses vector search. A customer asks about "error E1042" and the bot answers with the guide for E1024, because the two chunks mean almost the same thing. The old keyword search box can't find the "rain-proof jacket" product for "waterproof coat". On 300 real questions, each approach finds the right document in its top 10 less than 70% of the time.

## 2. Why one branch isn't enough

**Key idea:** keyword search compares **characters**, vector search compares **approximate meaning**. They fail in different places, so combining them fixes most of each other's misses.

```mermaid
flowchart TB
  A["'error E1042'"] --> K1["Full-text: matches E1042 exactly ✓"]
  A --> V1["Vector: E1024 is close in meaning ✗"]
  B["'waterproof coat'"] --> K2["Full-text: no word 'waterproof' ✗"]
  B --> V2["Vector: 'rain-proof jacket' ✓"]
```

An embedding model squeezes a whole passage into one vector; "E1042" and "E1024" differ by two characters and land in almost the same spot. An inverted index only knows which words a document contains, not that "waterproof" and "rain-proof" mean the same. Elasticsearch, OpenSearch, Vespa and Weaviate all have hybrid modes for this reason.

| Kind of question | Full-text | Vector |
| --- | --- | --- |
| Codes, IDs, SKUs, function names | good | poor |
| Synonyms, long paraphrases | poor | good |
| Vietnamese without diacritics | good if accents are stripped at index time | depends on the model |
| Question in another language than the documents | poor | good with a multilingual model |

## 3. Mental model

**Key idea:** retrieve wide with two cheap branches, fuse by rank, and only then use an expensive model to reorder the head of the list.

BM25 or `ts_rank_cd` scores have no upper bound and vary with document length; cosine distance lies in [0, 2]. A weighted sum of the two lets one side dominate. RRF only uses ranks: a document first in both branches gets 2/61, first in one branch gets 1/61.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Full-text only | codes, names, logs, short exact queries | users ask in natural sentences |
| Vector only | natural questions, few codes | codes, IDs or names matter |
| Hybrid RRF | the default for RAG and search boxes | you can't measure results and add it "just in case" |
| Hybrid + rerank | the top 5 decides the answer, a few hundred ms extra is acceptable | autocomplete needing < 50 ms |
| Weighted score sum | scores are normalised and weights tuned on an eval set | there's no eval set |

## 4. In Java

**Key idea:** one SQL query runs both branches in CTEs and fuses them with RRF; Java just passes parameters. Filter the tenant in **both** branches.

```java
List<Long> hybridSearch(String tenant, String q, float[] v) {
    return jdbc.sql("""
        WITH kw AS (                                       -- full-text branch, top 50
          SELECT id, row_number() OVER (ORDER BY rank DESC) AS r
          FROM (SELECT id, ts_rank_cd(tsv, query) AS rank
                FROM chunk, websearch_to_tsquery('simple', f_unaccent(:q)) query
                WHERE tenant_id = :tenant AND tsv @@ query
                ORDER BY rank DESC LIMIT 50) k),
        vec AS (                                           -- vector branch, top 50 (uses HNSW)
          SELECT id, row_number() OVER (ORDER BY dist) AS r
          FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
                FROM chunk WHERE tenant_id = :tenant
                ORDER BY embedding <=> CAST(:v AS vector) LIMIT 50) v)
        SELECT id, SUM(1.0 / (60 + r)) AS score          -- Reciprocal Rank Fusion
        FROM (SELECT * FROM kw UNION ALL SELECT * FROM vec) both_lists
        GROUP BY id ORDER BY score DESC LIMIT 30
        """)
        .param("tenant", tenant).param("q", q).param("v", Arrays.toString(v))
        .query((rs, i) -> rs.getLong("id"))
        .list();
}
```

Other languages: the SQL works verbatim from Go, Python or Node. Elasticsearch has an `rrf` retriever that fuses a `standard` (BM25) retriever with a `knn` one. Checked against pgvector 0.8.x and the Elasticsearch RRF docs.

::::deep[Vietnamese full-text in PostgreSQL: a tsvector column and unaccent]
PostgreSQL has no Vietnamese dictionary. The `simple` configuration (split on whitespace, lowercase) plus `unaccent` for diacritic-free search is good enough for most cases.

```sql
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() isn't IMMUTABLE, so it can't go straight into a generated column; wrap it:
CREATE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  RETURN public.unaccent('public.unaccent'::regdictionary, $1);

ALTER TABLE chunk ADD COLUMN tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', f_unaccent(coalesce(text, '')))) STORED;
CREATE INDEX ON chunk USING gin (tsv);
```

- `websearch_to_tsquery` understands familiar syntax: `"exact phrase"`, `-exclude`, `or`; unlike `to_tsquery`, it doesn't throw on odd input.
- Codes like `E1042` or `SKU-889`: `simple` keeps tokens as they are, but a hyphen may split a token; check with `SELECT to_tsvector('simple', 'SKU-889')`.
- For typo tolerance ("ao mua" → "áo mưa" already works thanks to unaccent, but "aó mựa" doesn't): `pg_trgm` with `similarity()` for short names, or move to Elasticsearch (see [Elasticsearch: analyzers and the inverted index](/en/posts/elasticsearch-indexing-co-ban)).
::::

::::deep[RRF in detail, weighted sums and Elasticsearch]
- Formula: for each document d, `score(d) = Σ_branches 1 / (k + rank(d))`, ranks starting at 1. A large `k` gives the tail of the list nearly the same weight as the head; `k = 60` is the value used in the original paper (Cormack et al., 2009) and Elasticsearch's default `rank_constant`.
- Each branch retrieves wide (`rank_window_size`, here 50) before fusing; with 5 per branch RRF has nothing to fuse.
- To lean towards one branch, multiply that branch's term by a weight (weighted RRF) and tune it on the eval set.
- A weighted score sum is only correct after normalising each branch (per-query min-max). It's sensitive to outliers; RRF has fewer parameters and is a good starting point.

Elasticsearch:

```json
{
  "retriever": {
    "rrf": {
      "retrievers": [
        { "standard": { "query": { "match": { "text": "error E1042" } } } },
        { "knn": { "field": "embedding", "query_vector": [0.12, -0.03], "k": 50, "num_candidates": 200 } }
      ],
      "rank_window_size": 50,
      "rank_constant": 60
    }
  }
}
```
::::

::::deep[Reranking: cross-encoders, latency and fallback]
- Vector search uses a **bi-encoder**: question and document are embedded separately and compared by distance. A **cross-encoder** reads the (question, document) pair in one model pass, so it captures fine relationships, at the cost of one pass per candidate.
- Options: a provider's rerank API, an open model run in-house (the bge-reranker family), or an LLM as grader. Spring AI 2.1 has `DocumentPostProcessor` hooks on `RetrievalAugmentationAdvisor` (for example `DecisionDocumentReranker`) to rerank after retrieval.
- Budget: rerank only 30–50 candidates; set a timeout (say 300 ms) and fall back to RRF order when it expires. A reranker failure must not fail the whole request.
- Measure before adding it: how much MRR it gains on the eval set, how much p95 latency it adds.

Retrieval metrics:

| Metric | Meaning |
| --- | --- |
| recall@k | share of questions with the right document in the top k |
| MRR | mean of 1/rank of the first right document |
| nDCG@k | accounts for graded relevance and position |

Build the eval set like the golden set in [Evaluating LLM output](/en/posts/danh-gia-output-llm): real questions with the correct document IDs approved by people.
::::

## 5. Working with AI

**Key idea:** AI writes the hybrid SQL and measurement harness quickly; you must check the sort direction, permission filters in both branches and how scores are combined.

**Hand to the AI:** the hybrid CTE, the `tsvector` column migration, a script computing recall@k and MRR from the eval set, question variants (no diacritics, abbreviations, with codes).

**Check yourself in AI-written code:**

- [ ] The vector branch sorts `<=>` **ascending** (smaller distance is closer).
- [ ] Each branch has a wide `LIMIT` (30–100) before fusion.
- [ ] Fusion is by rank (RRF) or by normalised scores, never raw score sums.
- [ ] Tenant and permission conditions are in **both** branches.
- [ ] Reranking has a timeout and a fallback, and runs on a few dozen candidates only.
- [ ] There are recall@k numbers before and after the change on the same eval set.

**Sample prompt:**

```text
The chunk table has tsv (tsvector) and embedding (vector(1536)), filtered by tenant_id.
1. Write a hybrid SQL query using RRF k=60, top 50 per branch, returning the top 30.
2. Explain the ORDER BY direction of each branch and why.
3. Write a script that reads eval.jsonl (question, correct ids) and prints recall@5,
   recall@20 and MRR for: full-text only, vector only, hybrid.
Don't add reranking until we have numbers.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find the bug in hybrid SQL, choose where search runs, read a latency incident.

### Exercise 1: Review SQL the AI wrote

The AI wrote the vector branch below, described as "fetches the 50 most relevant chunks for RRF". Hybrid recall is **lower** than full-text alone. Find the bug.

```sql
vec AS (
  SELECT id, row_number() OVER (ORDER BY dist DESC) AS r
  FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
        FROM chunk WHERE tenant_id = :tenant
        ORDER BY embedding <=> CAST(:v AS vector) DESC LIMIT 50) v)
```

::::deep[Solution to Exercise 1]
`<=>` returns a **distance**, not a similarity. `DESC` puts the 50 **farthest** chunks first, and RRF then adds them as if they were relevant. Hybrid is worse than full-text because the vector branch adds noise.

A test that proves it: a case where one chunk nearly repeats the question verbatim must rank 1 in the vector branch. Fix: drop both `DESC`. Also: the HNSW index only serves `ORDER BY embedding <=> ... ASC LIMIT n`, so the `DESC` version scans the whole table too. That's also why `row_number()` sits in the outer query: a window function placed directly over the table forces the planner to read every row.
::::

### Exercise 2: Choose where search runs

A shop has 2 million products, data in PostgreSQL. It needs diacritic-free search, typo tolerance, facets by brand and price range, suggestions while typing, plus "ask in natural language". The AI proposes (A) hybrid in PostgreSQL as in section 4, or (B) Elasticsearch with BM25 + `knn` + the `rrf` retriever, synced from PostgreSQL through CDC. Choose, and say what would change your mind.

::::deep[Solution to Exercise 2]
Choose **B**. Typo tolerance (fuzzy), facets (aggregations), search-as-you-type and Vietnamese analyzers are things Elasticsearch does out of the box; rebuilding them in PostgreSQL is costly and slower at 2 million rows with many facets. The price: one more system to run, and data a few seconds behind through CDC.

Switch to A when you only need internal RAG (no facets, no suggestions), data needs complex permission filtering in the same transaction, or the team can't staff Elasticsearch operations.
::::

### Exercise 3: Read an incident

After adding reranking: p95 of `/search` went from 180 ms to 1.4 s, and 6% of requests time out at the gateway (2 s). Traces: the `rerank` span takes 1.1 s, each request sends 200 candidates; the rerank provider returns 429 at peak. Diagnose, what to do in 15 minutes, root fix.

::::deep[Solution to Exercise 3]
Reranking 200 candidates synchronously is too many: time scales with candidates, and the call volume exceeds the quota, so you get 429s and client retries slow things further.

15 minutes: switch reranking off with a config flag and fall back to RRF order. Root fix: shrink the rerank window to 30–50. Add a 300 ms timeout with fallback to RRF; a circuit breaker for the rerank API (see [Timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)); re-measure MRR to confirm 50 candidates are still enough.
::::

## Remember

- [ ] Explain where full-text and vector search fail, with examples.
- [ ] Write a hybrid RRF query in PostgreSQL with permission filters in both branches.
- [ ] Explain why raw scores aren't added and what `k = 60` means.
- [ ] Put reranking in the right place: after fusion, a few dozen candidates, with a timeout and fallback.
- [ ] Measure recall@k and MRR before and after every change.
- [ ] Review AI-written hybrid SQL with the checklist in section 5, especially the `ORDER BY` direction.

## References

- [pgvector README: Hybrid search](https://github.com/pgvector/pgvector#hybrid-search) (use it with full-text search, combine with RRF or a cross-encoder)
- [Elasticsearch: Reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) (`rank_constant` defaults to 60)
- [PostgreSQL: Full Text Search](https://www.postgresql.org/docs/current/textsearch.html), [unaccent](https://www.postgresql.org/docs/current/unaccent.html)

Related: [Elasticsearch: analyzers, the inverted index and mapping](/en/posts/elasticsearch-indexing-co-ban).

## Useful phrases for interviews

- "Hybrid search fixed both the error-code and the synonym cases."
- "Lexical search is still the best for exact product codes."
- "Reciprocal rank fusion doesn't need the scores on the same scale."
- "We only send the top 50 candidates to the reranker."
- "A cross-encoder is more accurate but runs once per candidate."
- "Recall at 10 went from 68% to 84% with hybrid."
- "Reranking mainly improved mean reciprocal rank."
