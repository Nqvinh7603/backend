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
---

## Short answer

It's a **cascading failure**: slow LLM calls plus retries **hold threads for a long time**, and they **share a thread pool** with critical APIs, so when the pool drains **everything dies together**. Stop the bleeding with a **feature flag**; fix the root with **bulkhead, circuit breaker, fallback**.

```mermaid
flowchart TD
  R["Request needing LLM"] --> B["Bulkhead: max N"]
  B -->|"full"| F["Fallback immediately"]
  B --> C["Circuit breaker"]
  C -->|"open: errors, slow"| F
  C --> L["LLM provider"]
```

**3 points to say:**

1. First 15 minutes: **turn the feature off with a flag**, **cut retries, lower timeouts** to give threads back to other APIs.
2. Root fix: **a dedicated bulkhead**, **an overall deadline**, **one retry layer** honoring `retry-after`, a **circuit breaker that counts slow calls too**.
3. **Ordered fallback**: other provider/region → smaller model → default answer; **re-enable gradually** by tokens per minute.

## 1. What are the signs?

- LLM call p99 spikes (**4 s to 38 s**), the **429** rate rises.
- The web thread pool is **100% busy**; APIs that **don't use the LLM fail too**.
- 429s are often counted in **tokens/minute**, not just requests/minute: long prompts hit the limit early.

## 2. What do you do in the first 15 minutes?

1. **Switch the feature off** or down to a small share of users via feature flag.
2. **Cut retries, lower timeouts**: as threads are freed, other APIs recover.
3. **Record the numbers** (tokens/minute, 429 rate) to request a higher rate limit.

## 3. What's the root fix?

- **Bulkhead**: at most N concurrent LLM calls; when full, **return the fallback immediately**.
- **Circuit breaker** (Resilience4j) opening on failure rate **and slow-call rate**.
- **Ordered fallbacks**: another region or provider → a smaller model → a default answer; **log which branch was used**.
- **Re-enable gradually** (canary) based on measured tokens/minute.

## Follow-up questions

- **Risks of falling back to another model?** Prompts and quality checks were written for the primary model; the backup needs its own checks.
- **What stands out?** Separating saving traffic now (feature flag) from fixing the root (resource isolation).
- **Trap:** "The provider failed, so it's the provider's fault." The whole system going down is because you didn't isolate resources.

::::deep[Why token-per-minute 429s catch people out]
LLM provider rate limits usually have several axes: requests/minute, **input tokens/minute**, output tokens/minute. A burst of requests with long prompts (say RAG with 20,000 tokens) hits the input-token ceiling while request counts are still low. A dashboard tracking only requests/minute won't show it. Track tokens/minute against the quota, and make your own bulkhead/rate limiter count **tokens**, not just requests.
::::
