---
title: "An LLM feature has a 9-second p99: how do you bring latency down?"
level: senior
access: pro
order: 230
subtopic: llm-calls
tags: [llm, latency, streaming, prompt-caching]
posts: [chi-phi-va-do-tre-llm-api, goi-llm-tu-backend, tim-kiem-lai-full-text-vector-rerank]
related: [llm-streaming-sse-vs-async-job, prompt-caching-prefix-cache-miss, hybrid-search-and-reciprocal-rank-fusion, hybrid-search-postgres-or-elasticsearch]
quiz:
  question: "An LLM feature has a 9 s p99; most of the time goes into generating about 400 output tokens. The clearest lever?"
  options:
    - "Cut output tokens: shorter asks, a token limit, a compact schema"
    - "Turn on streaming to cut the total generation time"
    - "Add retries so slow requests are re-issued and finish sooner"
    - "Add server threads so the model generates tokens faster"
  answer: 0
  why: "Output tokens are generated one after another, so latency grows with their count. Streaming only brings the first words earlier; total time stays the same."
---

## Short answer

**Latency ≈ time to first token + output tokens × time per token.** Output tokens are **generated sequentially**, so **cutting output tokens** is the clearest lever.

```mermaid
flowchart TD
  A["High p99"] --> B["Split first token<br/>from generation time"]
  B -->|"slow generation"| C["Fewer output tokens, stream"]
  B -->|"slow first token"| D["Prompt cache,<br/>fewer input tokens"]
  C --> E["Still over 30 s?"]
  E -->|"yes"| F["Make it an async job"]
```

**3 points to say:**

1. **Cut output tokens** (ask for brevity, cap tokens, lean schema): 1,000 tokens at 50 tokens/s is **20 s**.
2. **Stream** so the first words arrive early (total unchanged), **cache the prompt** and **trim input tokens**; a **smaller model** only if measured quality holds.
3. p99 usually comes from **a few very long outputs** and **tool rounds adding up**; tasks **over 30 s** go **async**.

## 1. What levers are there?

| Lever | Effect | Cost |
|---|---|---|
| Fewer output tokens | Near-linear: 1,000 tokens at 50 tokens/s is 20 s | May omit points |
| Streaming | First words early, same total | Hard to retry midway |
| Prompt caching | Lower time to first token for long prefixes | Prefix must stay stable |
| Fewer input tokens | Fewer RAG chunks, summarised history | Lost context |
| Smaller model | Faster per token | Quality must be measured |
| Parallelism | Split documents, call in parallel | Uses rate limit |

## 2. How do you measure correctly?

- Separate **time to first token** from **generation time**.
- p99 is usually driven by **a few requests with very long output**.
- **Tool rounds add up**: each round is another model call; reduce rounds or **call tools in parallel**.

## 3. Still too slow?

- Tasks **over 30 s**: don't force them down; turn them into **async jobs** (202 + poll or webhook).

## Follow-up questions

- **Switching to a smaller model, how do you check quality?** Run the golden set on both models and compare before switching.
- **Perceived latency vs total time?** If the first words show at 500 ms, users will wait 10 s; streaming improves perception, not the total.
- **A new reranker sends `/search` p95 through the roof: now what?** Switch rerank off with a flag and fall back to RRF order; root fix: rerank only 30–50 candidates, ~300 ms timeout with fallback, a circuit breaker on the rerank API.
- **Trap:** "A shorter prompt is much faster." Input tokens affect time to first token; total time is mostly output tokens.

::::deep[Why output tokens are the bottleneck]
The model processes all input tokens **in parallel** in one pass (prefill), but generates output tokens **one at a time** (decode), each depending on the previous. 2,000 input tokens may prefill in a few hundred ms, while 1,000 output tokens at 50 tokens/s take 20 seconds. That's why asking for compact output (a strict JSON schema, "answer in at most 3 sentences", `max_tokens`) usually cuts latency more than any other optimisation.
::::

::::deep[When a reranker slows hybrid search]
A cross-encoder reads each (query, document) pair in its own model pass, so cost **scales with the number of candidates**; 200 candidates is slow and easily hits quota (429), client retries make it worse, and without a fallback a rerank error fails the whole request.

| Change | Why |
|---|---|
| Rerank window of 30–50 | The top of the RRF list already holds nearly all the right documents |
| 300 ms timeout, fall back to RRF | Reranking is an improvement, not a requirement |
| Circuit breaker, no retry storms | Avoid amplifying load when the provider is overloaded |
| Measure MRR before and after | Prove the rerank is worth the extra latency |

Autocomplete needs under ~50 ms and has no room for reranking; RAG can afford a few hundred ms more. Self-hosting an open bge-reranker model avoids quota limits at the cost of running GPU/CPU yourself.
::::
