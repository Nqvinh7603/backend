---
title: "How do circuit breakers and bulkheads stop cascading failures?"
level: mid
access: pro
order: 330
subtopic: resilience
tags: [resilience, circuit-breaker, bulkhead, resilience4j]
posts: [timeout-retry-va-circuit-breaker]
related: [timeout-retry-backoff-jitter, api-gateway-spring-cloud-gateway, sync-vs-async-service-communication]
---

## Short answer

A **circuit breaker** has three states: **CLOSED** counts the failure and slow-call rates, **OPEN** rejects immediately once a threshold is crossed so you **fail fast** and the other side can recover, **HALF_OPEN** lets a few trial calls through to decide whether to close or reopen. A **bulkhead** caps concurrent calls per dependency so a slow provider **only uses its own share**. Combine with timeouts, single-layer retries and fallbacks to stop **cascading failure**.

## 1. What does a Resilience4j config look like?

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .slidingWindowSize(50).failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2)).slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30))
    .permittedNumberOfCallsInHalfOpenState(5).build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

**Count slow calls too**: a dependency that's 10× slower usually doesn't return errors; it just **holds resources**.

## 2. With virtual threads, do you still need a bulkhead?

- **Yes**: threads are cheap, but the HTTP connection pool, memory for waiting requests, quotas and the third party's capacity are still finite.
- The **semaphore** variant is usually enough; no separate thread pool needed.

## 3. How does one provider at 10× latency take down everything?

```text
timeout too long → threads, connections held → multi-layer retries multiply load
→ user requests queue → health checks slow down
→ instances get restarted → load piles onto the remaining ones
```

## 4. What breaks that chain?

- **Timeouts** based on p99 and **an overall deadline**.
- **Retries at one layer only**, with jitter and a retry budget.
- A breaker that counts **slow calls**; **a dedicated bulkhead** for that provider.
- **Business fallbacks**: stale cache, "processing", disable side features.
- **Liveness probes that don't depend** on external dependencies.

## Summary

- Breaker: CLOSED → OPEN → HALF_OPEN; counts both failures and slowness.
- Bulkhead: per-dependency concurrency cap, even with virtual threads.
- Timeouts, single-layer retries, business fallbacks.
- An open breaker is a symptom, not the cause.

## Follow-up questions

- **What does the fallback return?** It depends on the business; payments must never fake success: return "processing" and reconcile later.
- **Decorator order?** Retry wraps CircuitBreaker, so every retry attempt is counted by the breaker.
- **What is `minimumNumberOfCalls` for?** It stops the breaker judging the failure rate after only 2–3 calls; without it, one stray error during low traffic can open the breaker.
- **Does Spring Framework 7 have built-in resilience?** It has `@Retryable` and `@ConcurrencyLimit` (enabled with `@EnableResilientMethods`), but **no circuit breaker**; you still need Resilience4j for that.
- **Trap:** "Liveness probes should check the DB and external services." A slow dependency then makes Kubernetes restart healthy pods en masse.

::::deep[Monitoring the breaker]
Export breaker state metrics (Resilience4j ships them for Micrometer: `resilience4j_circuitbreaker_state`, failure rate, slow-call rate) and **alert on transitions to OPEN**. An open breaker means the dependency is in trouble: the alert should lead on-call to that dependency's dashboard, not stop at "breaker open".
::::

::::deep[The three states step by step, and when you don't need a breaker]
```text
CLOSED ──failure/slow rate ≥ threshold──▶ OPEN ──waitDuration elapses──▶ HALF_OPEN
  ▲                                         ▲                               │
  └──────── trial calls succeed ───────────┴──── trial calls fail ──────────┘
```

- **CLOSED**: let calls through, count them in a sliding window (by call count or by time).
- **OPEN**: throw `CallNotPermittedException` immediately without calling; the fallback (if any) runs here.
- **HALF_OPEN**: allow only `permittedNumberOfCallsInHalfOpenState` calls through as probes.

You don't need a breaker for in-process calls, or for a dependency whose failure **must** fail the request with no sensible fallback; there a timeout plus failing fast is enough.
::::
