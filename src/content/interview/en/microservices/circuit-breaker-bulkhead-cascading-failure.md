---
title: "How do circuit breakers and bulkheads stop cascading failures?"
level: mid
access: pro
order: 80
tags: [resilience, circuit-breaker, bulkhead, resilience4j]
posts: [timeout-retry-va-circuit-breaker]
related: [timeout-retry-backoff-jitter, api-gateway-spring-cloud-gateway, sync-vs-async-service-communication]
---

## Short answer

A circuit breaker has three states: CLOSED counts the failure and slow-call rate, OPEN rejects immediately once a threshold is crossed so you fail fast and the dependency can recover, HALF_OPEN lets a few trial calls through to decide whether to close or reopen. A bulkhead caps concurrent calls per dependency so one slow provider only consumes its own share. Combined with timeouts, single-layer retries and fallbacks, they stop cascading failures.

## Deep dive

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .slidingWindowSize(50)
    .failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2))
    .slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30))
    .permittedNumberOfCallsInHalfOpenState(5)
    .build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

Counting slow calls matters: a dependency that is 10x slower usually doesn't return errors, it just holds resources.

### Bulkheads with virtual threads

Still needed. Virtual threads make threads cheap, but the HTTP connection pool, memory for waiting requests, quotas and the third party's capacity are still finite. A semaphore bulkhead is usually enough; no dedicated thread pool required.

### One provider gets 10x slower and takes the whole system down

The usual chain: timeouts too long → threads and connections pinned → multi-layer retries multiply load → user requests queue → health checks slow down → instances get restarted → load piles onto the survivors. Fixes:
- Timeouts based on p99 and an overall deadline.
- Retry at one layer with jitter and a retry budget.
- A breaker that counts slow calls; a dedicated bulkhead for that provider.
- Business fallbacks (stale cache, "processing", disable a non-critical feature).
- Liveness checks that don't depend on external dependencies.

## Tips & follow-ups

- Follow-up: "What does the fallback return?" → depends on the domain; for payments never fake success, return "processing" and reconcile later.
- Resilience4j decorator order: Retry wraps CircuitBreaker so every attempt is counted by the breaker.
- Senior angle: expose breaker state as a metric and alert on OPEN; an open breaker is a symptom, not the root cause.
- **Common misconception:** liveness probes should check the DB and external services. A slow dependency then makes Kubernetes restart healthy pods en masse.
