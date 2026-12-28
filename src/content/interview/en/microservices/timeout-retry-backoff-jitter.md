---
title: "Why does every outbound call need a timeout, and how do you retry correctly with backoff and jitter?"
level: junior
access: pro
order: 310
subtopic: resilience
tags: [resilience, timeout, retry]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, idempotency-key-external-call-timeout, idempotency-distributed-systems, timeout-budget-sync-service-calls]
quiz:
  question: "Three layers call in sequence and each makes at most 3 attempts (the first call included). When the last one fails, how many calls can it get per request, and what is the fix?"
  options:
    - "3 calls; retrying at several layers is fine"
    - "27 calls; retry at one layer only, with a retry budget"
    - "9 calls; add retries at a fourth layer to be safe"
    - "1 call; upper layers cancel their retries when a lower one retried"
  answer: 1
  why: "Retries at several layers multiply: 3 × 3 × 3 = 27 calls hitting the very dependency that is struggling. Retry at one layer, with a retry budget, backoff and jitter, so you do not make the outage worse."
  wrong:
    - "Each upper layer repeats the lower layer's whole retry chain, so calls multiply instead of stopping at 3."
    - "9 counts only two layers; three give 3 × 3 × 3. A fourth retrying layer would push it to 81."
    - "Layers know nothing of each other's retries. An upper layer just sees an error and calls again, unless you design a budget."
---

## Short answer

Without timeouts, one hung dependency can hold all your threads. Retry only transient errors, at one layer, waiting longer each time (backoff) with a random delay (jitter).

```mermaid
flowchart TD
  C["Call dependency, with timeout"] --> E["What error?"]
  E -->|"400, 401, 404, 422"| N["Don't retry"]
  E -->|"timeout, 429, 503"| I["Idempotent operation?"]
  I -->|"no"| N
  I -->|"yes"| R["Backoff + full jitter"]
```

**3 points to say:**

1. Always set timeouts and an overall deadline.
2. Don't retry errors caused by the request.
3. Retry at one layer, with limits.

## 1. Missing timeouts exhaust the thread pool

Tomcat has 200 threads by default. Every request that calls SMS without a timeout holds one of them, and at 200 every API has to queue, including those that never touch SMS.

Set a short connect timeout, 1–2 seconds. Base the read timeout on the other side's p99, the time within which 99% of calls finish; don't keep the default, which is often very long or infinite. Add an overall deadline across attempts: with a 3-second read timeout and 3 attempts, the user has already waited 9 seconds.

## 2. Which errors to retry and which not to

| Retry | Don't retry |
|---|---|
| timeouts, connection errors | 400, 401, 403, 404, 422 |
| 429 (honor `Retry-After`) | validation, business errors |
| 502, 503, 504 | non-idempotent writes |

A bad request stays bad when you resend it unchanged.

## 3. Backoff and jitter spread retries out

If a thousand clients fail together and all wait exactly 100 ms, a dependency that has just recovered gets all thousand requests again. Jitter spreads them out:

```java
long exp = Math.min(10_000, 100 * (1L << attempt));          // 100, 200, 400… max 10 s
long sleep = ThreadLocalRandom.current().nextLong(exp + 1);  // full jitter: 0..exp
```

## 4. Retry at one layer, with a retry budget

If each layer makes at most 3 attempts, the last one gets 3 × 3 × 3 = 27 calls for one request, just when it is struggling. Pick one layer to retry and set a retry budget, for example retries under 10% of traffic.

## Follow-up questions

- **Connect or read timeout: which is safer to retry?** Connect, because the request never got there. After a read timeout the other side may have finished the work.
- **Can `@TimeLimiter` wrap synchronous code?** No, only `CompletionStage` and reactive types; for synchronous code set the timeout on the HTTP client.
- **Trap:** Raising the retry count while a dependency is overloaded adds load to it and turns slow into down.
