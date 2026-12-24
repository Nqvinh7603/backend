---
title: "How do circuit breakers and bulkheads stop cascading failures?"
level: mid
access: pro
order: 330
subtopic: resilience
tags: [resilience, circuit-breaker, bulkhead, resilience4j]
posts: [timeout-retry-va-circuit-breaker]
related: [timeout-retry-backoff-jitter, api-gateway-spring-cloud-gateway, sync-vs-async-service-communication]
quiz:
  question: "An SMS provider takes 30 seconds per call and holds every thread, so even the unrelated payment API hangs. Which mechanism caps the resources it can use?"
  options:
    - "Retry three times at every layer so slow calls succeed sooner"
    - "A bulkhead for SMS: cap the number of concurrent calls to it"
    - "Raise the thread pool to 2,000 so a thread is always free"
    - "A liveness probe that calls SMS so Kubernetes restarts the pod"
  answer: 1
  why: "A bulkhead partitions resources per dependency, so a slow SMS provider only fills its own share. A bigger pool only delays the problem as threads still get held, and a liveness probe on an external dependency just restarts pods for nothing."
  wrong:
    - "Retries at every layer multiply the calls, each holding a thread for another 30 seconds, so it gets worse."
    - "2,000 threads also end up held by 30-second calls, just a little later, and they cost more memory."
    - "Restarting the pod does not make the SMS provider faster. Pods just keep restarting and take payments down too."
---

## Short answer

A **circuit breaker** sees a dependency failing or slow past a threshold, **opens**, and rejects calls at once so the other side can recover. A **bulkhead** caps concurrent calls to **each** dependency. Together they stop **cascading failure**.

```mermaid
flowchart TD
  C["CLOSED: count errors, slow calls"] -->|"over threshold"| O["OPEN: reject at once"]
  O -->|"waitDuration over"| H["HALF_OPEN: a few trial calls"]
  H -->|"trials succeed"| C
  H -->|"trials still fail"| O
```

**3 points to say:**

1. The breaker counts errors and slow calls.
2. A separate bulkhead per dependency.
3. Add timeouts, one-layer retry, fallbacks.

## 1. How does one slow provider take down everything?

Like a ship with sealed compartments: a hole floods only that compartment. Without them, water spreads through the whole ship.

```text
SMS takes 30 s → all threads held → payment API hangs too
→ health checks slow → pods restarted → load piles onto the rest
```

A bigger thread pool only delays it: new threads get held too.

## 2. What does Resilience4j config look like?

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2)).slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30)).build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

A slow dependency usually returns no error, it just **holds resources**; that is why slow calls must count.

## 3. What else do you need?

- **Timeouts** based on p99, **retry at one layer** with jitter.
- **Business fallbacks**: stale cache, "processing"; never fake a successful payment.
- Virtual threads still need bulkheads: connection pools and third-party quotas are still finite.

## Follow-up questions

- **Decorator order?** Retry wraps CircuitBreaker, so every attempt is counted by the breaker.
- **Does Spring Framework 7 ship a circuit breaker?** It has `@Retryable` and `@ConcurrencyLimit`, but no breaker; keep Resilience4j.
- **Trap:** "Liveness probes should check the DB and external services." A slow dependency makes Kubernetes restart many healthy pods.
