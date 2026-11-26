---
title: "Why does every outbound call need a timeout, and how do you retry correctly with backoff and jitter?"
level: junior
access: free
order: 70
tags: [resilience, timeout, retry]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, idempotency-key-external-call-timeout, idempotency-distributed-systems]
---

## Short answer

Without a timeout, a hanging dependency holds a thread forever; thread pools are finite (Tomcat defaults to 200), so within minutes even unrelated APIs die. Retry only transient errors (timeouts, connection errors, 429, 502, 503, 504), never request errors (400, 401, 403, 404, 422). Retries use capped exponential backoff with jitter so clients don't all hammer back at the same moment.

## Deep dive

### Timeouts

- Short connect timeout (1–2 seconds): if you can't connect quickly you usually won't.
- Read timeout based on the dependency's p99 plus margin, not the 30–60 second default.
- An overall deadline covering all retries, so users don't wait 3 × timeout.

### Retries

A request error resent unchanged is still an error. Honour `Retry-After` when present. Retry writes only when they are definitely idempotent (usually via an idempotency key).

### Backoff and jitter

```java
long cap = 10_000, base = 100;
long exp = Math.min(cap, base * (1L << attempt));
long sleep = ThreadLocalRandom.current().nextLong(exp + 1); // full jitter
```

Backoff (100 ms, 200, 400…) gives the other side time to recover. Without jitter, thousands of clients that failed together retry together, producing synchronised waves (thundering herd) against an already weak service. Full jitter (random between 0 and the cap) spreads load best.

Retrying at several layers multiplies load: 3 layers × 3 attempts = 27 calls for one request. Retry at one layer only, closest to the failure, and cap it with a retry budget (e.g. at most 10% of traffic may be retries).

## Tips & follow-ups

- Follow-up: "What timeout is reasonable?" → measure the dependency's p99/p99.9, set the timeout above it, revisit when SLAs change.
- In Spring: configure timeouts on the HTTP client behind `RestClient`/`WebClient` (JDK HttpClient, Reactor Netty), retries with Resilience4j `Retry`.
- Senior angle: a connect timeout is safer to retry than a read timeout, because after a read timeout the other side may already have done the work.
- **Common misconception:** more retries make the system more robust. When a dependency is overloaded, unbounded retries are exactly what knocks it over.
