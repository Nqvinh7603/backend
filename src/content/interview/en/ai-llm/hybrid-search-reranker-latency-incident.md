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

First switch reranking off with a config flag and fall back to RRF order to save traffic. The usual cause is reranking too many candidates synchronously: a cross-encoder runs once per candidate, so 200 candidates are slow and easily exceed the quota (429). Root fix: rerank only 30-50 fused candidates, a timeout around 300 ms with fallback to RRF order, and a circuit breaker on the rerank API.

## Deep dive

### Why reranking is slow

Vector search uses a bi-encoder: question and document are embedded separately and compared by distance, which is cheap. A cross-encoder reads the (question, document) pair in one model pass, so it's more accurate, but time scales with the number of candidates.

### Reading the traces

- The `rerank` span takes most of the time and grows with the number of candidates sent.
- 429s from the provider at peak, and client retries slow things further.
- No fallback, so a rerank failure becomes a request failure.

### Redesign

| Step | Why |
| --- | --- |
| Rerank window of 30-50 | the head of the RRF list already holds almost all the right documents |
| 300 ms timeout, fallback to RRF | reranking is an improvement, not a requirement |
| Circuit breaker, no retry storms | avoid amplifying an overloaded provider |
| Measure MRR before and after | prove reranking is worth the added latency |

If MRR barely improves over RRF on the eval set, drop reranking on latency-sensitive paths such as autocomplete.

## Tips & follow-ups

- Use numbers: autocomplete needs under about 50 ms, with no room for reranking; RAG can accept a few hundred ms because the top 5 decides the answer.
- Follow-up: "Self-host or API?" → an open bge-reranker-family model in-house avoids quotas and sending data out, at the cost of running the hardware.
- Spring AI 2.1 has `DocumentPostProcessor` (for example `DecisionDocumentReranker`) hooks on `RetrievalAugmentationAdvisor`.
