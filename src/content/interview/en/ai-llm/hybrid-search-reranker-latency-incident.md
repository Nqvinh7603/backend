---
title: "Adding a reranker to hybrid search raised `/search` p95 from 180 ms to 1.4 s, with 6% of requests timing out. What do you do?"
level: senior
access: pro
order: 240
tags: [rerank, cross-encoder, latency, fallback]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, hybrid-search-postgres-or-elasticsearch, agent-tool-idempotency-double-refund]
---

## Short answer

First **switch reranking off with a config flag** and fall back to **RRF order** to save the traffic. The usual cause is **reranking too many candidates synchronously**: a cross-encoder runs **once per candidate**, so 200 candidates are slow and easily hit the quota (**429**). Root fix: rerank only **30–50** candidates, a **~300 ms timeout**, fall back to RRF order on expiry, and a **circuit breaker** around the rerank API.

## 1. Why is reranking slow?

| | Bi-encoder (vector search) | Cross-encoder (rerank) |
|---|---|---|
| How | Embeds query and document separately, compares distance | Reads the (query, document) pair in one model pass |
| Cost | Cheap | Proportional to the candidate count |
| Accuracy | Moderate | Higher |

## 2. What does the trace show?

- The `rerank` span takes **most of the time** and grows with the number of candidates sent.
- **429s** from the provider at peak; client **retries** make it slower.
- **No fallback**, so a rerank failure fails the whole request.

## 3. How do you redesign it?

| Change | Why |
|---|---|
| A 30–50 rerank window | The top of the RRF list already holds nearly all correct documents |
| 300 ms timeout, fall back to RRF | Reranking is an improvement, not a requirement |
| Circuit breaker, no retry storms | Avoid amplification when the provider is overloaded |
| Measure MRR before and after | Prove reranking is worth the extra latency |

If MRR barely improves over RRF, **drop reranking** on latency-sensitive flows like autocomplete.

## Summary

- Save it first: disable reranking with a flag, use RRF order.
- Cross-encoder cost scales with the candidate count.
- Rerank 30–50, 300 ms timeout, fallback, circuit breaker.
- Keep reranking only if MRR rises meaningfully.

## Follow-up questions

- **Latency budgets per flow?** Autocomplete needs under ~50 ms, no room for reranking; RAG can afford a few hundred ms because the top 5 decides the answer.
- **Self-host the reranker or use an API?** Open models like the bge-reranker family run internally, avoiding quotas and keeping data in-house, at the cost of running GPU/CPU capacity.
- **Trap:** "Reranking more candidates is always better." Most correct documents are already near the top; extra candidates mostly add latency.

::::deep[Reranking in Spring AI]
Spring AI 2.1 has `DocumentPostProcessor` (e.g. `DecisionDocumentReranker`) plugged into `RetrievalAugmentationAdvisor`, running after retrieval and before the context is added to the prompt. Wrap this step in a timeout and circuit breaker (Resilience4j), and on failure return the list in its original order, so reranking can never break the whole request.
::::
