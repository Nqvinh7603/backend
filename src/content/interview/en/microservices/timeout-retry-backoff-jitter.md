---
title: "Why does every outbound call need a timeout, and how do you retry correctly with backoff and jitter?"
level: junior
access: free
order: 310
subtopic: resilience
tags: [resilience, timeout, retry]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, idempotency-key-external-call-timeout, idempotency-distributed-systems, timeout-budget-sync-service-calls]
quiz:
  question: "Three layers call in sequence and each retries up to 3 times. When the last one fails, how many calls can it get per request, and what is the fix?"
  options:
    - "3 calls; retrying at several layers is fine"
    - "27 calls; retry at one layer only, with a retry budget"
    - "9 calls; add retries at a fourth layer to be safe"
    - "1 call; upper layers cancel their retries when a lower one retried"
  answer: 1
  why: "Retries at several layers multiply: 3 × 3 × 3 = 27 calls hitting the very dependency that is struggling. Retry at one layer, with a retry budget, backoff and jitter, so you do not make the outage worse."
---

## Short answer

**Without timeouts**, a hung dependency holds threads forever; pools are finite (**Tomcat defaults to 200**), so even unrelated APIs die. Retry only **transient errors**, **never errors caused by the request**, and retry with **capped exponential backoff and jitter**.

```mermaid
flowchart TD
  C["Call dependency with timeout"] --> E["Which error?"]
  E -->|"400, 401, 404, 422"| N["Don't retry"]
  E -->|"timeout, 429, 503"| I["Operation idempotent?"]
  I -->|"no"| N
  I -->|"yes"| R["Backoff + full jitter"]
```

**3 points to say:**

1. **Always set timeouts**: short connect (1–2 seconds), read based on the other side's **p99**, plus an **overall deadline** across retries.
2. Retry only **transient errors** (timeouts, connection errors, 429, 502–504); retry writes only when **surely idempotent**.
3. **Exponential backoff + full jitter** prevents a thundering herd; retry at **one layer** with a **retry budget** (3 layers × 3 tries = 27 calls).

## 1. How do you set timeouts?

- **Short connect timeout** (1–2 seconds): if you can't connect, you usually never will.
- **Read timeout** from the other side's p99 plus a margin, not the 30–60-second default.
- **An overall deadline** across retries, so users don't wait 3 × the timeout. Splitting the time budget across a whole service chain is covered in [Timeouts for a chain of synchronous services](/en/interview/web-api/timeout-budget-sync-service-calls/).

## 2. Which errors do you retry?

| Retry | Don't retry |
|---|---|
| Timeouts, connection errors | 400, 401, 403, 404, 422 |
| 429 (honour `Retry-After`) | Validation, business errors |
| 502, 503, 504 | Non-idempotent writes |

A request error resent unchanged is still wrong. Writes are retried only when **definitely idempotent** (usually via an idempotency key).

## 3. Backoff and jitter

```java
long cap = 10_000, base = 100;
long exp = Math.min(cap, base * (1L << attempt));            // 100, 200, 400… up to 10 s
long sleep = ThreadLocalRandom.current().nextLong(exp + 1);  // full jitter: 0..exp
```

- **Backoff** gives the other side time to recover.
- Without **jitter**, thousands of clients that failed together retry together (**thundering herd**).
- **Full jitter** (random from 0 to the max) spreads load most evenly.

## 4. How many layers should retry?

- Multiple layers **multiply load**: 3 layers × 3 attempts = **27 calls** for one request.
- Retry at **one layer**, closest to the failure.
- Cap it with a **retry budget**: e.g. at most 10% of traffic can be retries.

## Follow-up questions

- **What timeout is reasonable?** Measure the dependency's p99/p99.9, set it above that, revisit when SLAs change.
- **Is a connect or read timeout safer to retry?** Connect: after a read timeout the other side may have finished processing.
- **How do you stack Retry, CircuitBreaker and TimeLimiter in Resilience4j?** Spring Boot's default is `Retry(CircuitBreaker(RateLimiter(TimeLimiter(Bulkhead(call)))))`. Each attempt gets its own timeout and is counted by the breaker; when the breaker is open, don't retry `CallNotPermittedException`.
- **Does `@TimeLimiter` work for synchronous code?** No, it only wraps `CompletableFuture`/reactive types; synchronous calls need the timeout set on the HTTP client.
- **Trap:** "More retries make the system more resilient." When a dependency is overloaded, unbounded retries are what finish it off.

::::deep[Configuring it in Spring]
`RestClient`/`WebClient` don't come with sensible timeouts: configure the underlying HTTP client (JDK `HttpClient` via `JdkClientHttpRequestFactory`, Reactor Netty for `WebClient`), both connect and read/response timeouts. For retries, Resilience4j `Retry` with `IntervalFunction.ofExponentialRandomBackoff(...)` gives backoff + jitter, and `retryOnException` limits it to transient errors.
::::
