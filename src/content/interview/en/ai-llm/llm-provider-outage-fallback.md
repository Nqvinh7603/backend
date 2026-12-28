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
    - "Storing a long reply does not lock the database. The payment API stops responding because no thread is free to take requests."
    - "The reverse: retries make each request hold its thread longer and draw more 429s. More retries only make it worse."
---

## Short answer

Slow LLM calls plus retries hold threads for a long time. The payment API shares that pool, so it runs out of threads too. Turn the LLM feature off with a feature flag first, then separate the pools.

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

## 1. Slow LLM calls exhaust the shared thread pool

Take a service with 200 threads. Normally an LLM call takes 2 seconds, so 10 requests per second hold 20 threads. The provider slows down, retries pile on, and each request now holds its thread for 20 seconds: 10 × 20 = 200, the whole pool. The payment API never calls the LLM, but it needs a thread and none is left.

A thread dump shows it: most threads are waiting on HTTP to the provider.

## 2. Incident response in the first 15 minutes

Turn the LLM feature off with a feature flag. If there is no flag, lower the timeout and remove the retries, and threads will come back. Watch the pool and the payment API's latency until they are back to normal.

## 3. Bulkhead, circuit breaker and fallback order

Limit how many LLM calls run at once with their own pool or a `Semaphore` (a bulkhead). When it is full, return the fallback at once without queueing. Each request gets a total deadline and one retry layer that honours `retry-after`. The circuit breaker has to count slow calls, because a struggling provider can still return 200.

Fall back in this order:

1. Another provider or region.
2. A smaller model.
3. A default answer saying the feature is paused.

When the provider recovers, open up gradually by tokens per minute so you don't hit 429 again.

## Follow-up questions

- **Do virtual threads make this go away?** They ease the thread shortage, but you still need the `Semaphore`. Without it, thousands of calls hit the provider at once.
- **Does switching providers need preparation?** A prompt tuned for one model may do poorly on another, so test it beforehand.
- **Trap:** Seeing 429 and adding retries. An overloaded provider gets even more requests, and each of your threads is held longer.
