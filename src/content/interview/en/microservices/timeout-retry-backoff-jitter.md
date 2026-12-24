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

**Without timeouts**, a hung dependency holds threads forever and even unrelated APIs die. Retry only **transient errors**, at **one layer**, with **growing backoff plus jitter** (random delay).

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

## 1. How do you set timeouts?

Like calling someone who never picks up: let it ring forever and you can't do anything else. When calling back, wait longer each time instead of redialing nonstop.

- **Connect timeout** short (1–2 s).
- **Read timeout** based on the other side's p99, not the default (often very long or infinite).
- An **overall deadline** across retries, so users don't wait 3 timeouts.

## 2. Which errors to retry?

| Retry | Don't retry |
|---|---|
| timeouts, connection errors | 400, 401, 403, 404, 422 |
| 429 (honor `Retry-After`) | validation, business errors |
| 502, 503, 504 | non-idempotent writes |

A request-caused error stays wrong when resent unchanged.

## 3. Backoff, jitter and retry layers?

```java
long exp = Math.min(10_000, 100 * (1L << attempt));          // 100, 200, 400… max 10 s
long sleep = ThreadLocalRandom.current().nextLong(exp + 1);  // full jitter: 0..exp
```

- Without jitter, a thousand clients failing together retry together (thundering herd).
- Retrying at several layers **multiplies load**: 3 layers × 3 attempts = **27 calls** onto a struggling dependency.
- Retry at one layer only, with a **retry budget** (e.g. at most 10% of traffic is retries).

## Follow-up questions

- **Connect or read timeout: which is safer to retry?** Connect: after a read timeout, the other side may have finished.
- **Can `@TimeLimiter` wrap synchronous code?** No, it only wraps async types (`CompletionStage`, reactive); set sync timeouts on the HTTP client.
- **Trap:** "More retries make the system sturdier." When a dependency is overloaded, unbounded retries are what finish it off.
