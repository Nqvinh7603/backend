---
title: "The LLM provider slows down and returns 429, and the whole service goes down with it: how do you diagnose and fix it?"
level: senior
access: pro
order: 240
subtopic: llm-calls
tags: [llm, incident, bulkhead, circuit-breaker, fallback]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-call-timeout-retry-deadline, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "The LLM provider is slow and returns 429; the payment API, which does not use the LLM, times out too. Most common root cause?"
  options:
    - "The LLM provider also blocks the payment API's outbound traffic"
    - "The database is locked because LLM answers are too long to store"
    - "Missing retries make LLM calls fail too quickly and in bursts"
    - "Shared thread pool: slow LLM calls plus retries hold threads and drain it"
  answer: 3
  why: "Slow LLM calls plus retries hold threads for a long time, and sharing the pool with critical APIs means a drained pool takes everything down. Fix with a separate bulkhead, a deadline, one retry layer and a circuit breaker; more retries make it worse."
  wrong:
    - "The provider only answers calls made to it; it has no way to touch the payment API's traffic."
    - "Storing a long reply does not lock the database. The payment API dies because no thread is free to take requests."
    - "The reverse: retries make each request hold its thread longer and draw more 429s. More retries only make it worse."
---

## Short answer

This is **a cascading failure**: slow LLM calls plus retries **hold threads for long**, in **the same thread pool** as critical APIs, so when the pool runs dry **everything dies together**. Stop the bleeding with **a feature flag**.

```mermaid
flowchart TD
  R["Request needing LLM"] --> B["Bulkhead: max N"]
  B -->|"full"| F["Fallback immediately"]
  B --> C["Circuit breaker"]
  C -->|"open: errors, slow"| F
  C --> L["LLM provider"]
```

**3 points to say:**

1. A separate pool for LLM calls.
2. The circuit breaker counts slow calls too.
3. An ordered fallback.

## 1. What do you do in the first 15 minutes?

Like one supermarket checkout with a broken card reader whose queue spills over and blocks the aisle: first, close that checkout.

- Turn the LLM feature off with a feature flag.
- Cut retries and lower timeouts to give threads back to other APIs.
- Watch the pool and the payment API's latency.

## 2. What does the root fix include?

- **Bulkhead**: a separate pool or `Semaphore` for LLM calls, so draining it doesn't drag other APIs down.
- **A total deadline** and **one retry layer** honouring `retry-after`.
- **A circuit breaker** that counts slow calls, not only failures.

## 3. In what order do you fall back?

| Step | Fallback |
|---|---|
| 1 | another provider or region |
| 2 | a smaller model |
| 3 | a default answer saying it's temporarily unavailable |

When the provider recovers, ramp back up gradually by tokens per minute.

## Follow-up questions

- **How do you recognize it?** Unrelated APIs time out, the thread pool is full, many threads wait on HTTP to the provider.
- **Why not retry harder?** Retrying an overloaded provider makes it worse and holds threads longer.
- **Trap:** "The payment API doesn't call the LLM, so it's unaffected." A shared pool drains for everyone.
