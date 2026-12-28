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

A circuit breaker counts failed and slow calls; past a threshold it opens and rejects at once. A bulkhead caps concurrent calls to each dependency. Together they keep one slow provider from holding every thread in the service.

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

## 1. SMS takes 30 seconds and payments hang with it

The SMS provider returns no errors, it just answers after 30 seconds. Tomcat has 200 threads by default, so 7 SMS calls per second are enough to hold them all (7 × 30 = 210). The payment API has nothing to do with SMS, yet it has no thread left to run on.

```text
SMS takes 30 s → all threads held → payment API hangs too
→ health checks slow → pods restarted → load piles onto the rest
```

A bigger thread pool only makes this happen later.

## 2. Twenty slots for SMS, and over 2 seconds counts as slow

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2)).slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30)).build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

SMS holds at most 20 threads, and the other 180 keep serving payments.

The breaker opens when at least 50% of calls fail, or at least 50% take longer than 2 seconds. Leave out the slow-call part and it stays closed through the whole incident above, because SMS never returned an error. After 30 seconds open, it lets a few trial calls through before deciding whether to close.

## 3. What the user sees when a call is rejected

A product list can come from a stale cache, and an SMS can be queued for later. A payment should say "processing"; never fake a success.

Every call still needs a timeout, set with p99 in mind. Keep retries at one layer, with jitter.

## Follow-up questions

- **Retry or CircuitBreaker on the outside?** Retry, so the breaker counts every attempt.
- **Can virtual threads replace the bulkhead?** No. Connection pools and third-party quotas are still finite.
- **Does Spring Framework 7 ship a breaker?** No. It has `@Retryable` and `@ConcurrencyLimit`; for a breaker, keep Resilience4j.
- **Trap:** If the liveness probe calls the DB and SMS, one slow SMS provider makes Kubernetes restart a whole set of healthy pods.
