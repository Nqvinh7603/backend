---
title: "A request crosses a chain of 4 synchronous services — how do you set timeouts so one slow dependency can't take everything down?"
level: senior
access: pro
order: 210
tags: [timeout, resilience, microservices]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [what-happens-when-calling-https-url, server-overload-502-503-504, idempotency-key-rest-api]
---

## Short answer

Set an overall deadline at the edge (e.g. 2s) and propagate it down the chain so each hop uses only the remaining time; inner timeouts are always shorter than outer ones. A slow dependency is dangerous because threads and connections are held while waiting — the thread pool drains and your service stops serving even unrelated requests. Defend with short p99-based timeouts, bulkheads with separate pools, circuit breakers with fallbacks, and bounded retries at a single layer.

## Deep dive

### Why a slow third-party API takes your service down
Tomcat has 200 threads. The partner API goes from 100ms to 30s; at 50 requests/second calling it, all 200 threads are waiting within 4 seconds. Health checks and every other endpoint queue up, the LB marks the instance dead — the failure cascades upstream.

### Designing timeouts
- **Budget from the outside in**: gateway 2s → A 1.8s → B 1.2s → C 800ms. Never let an inner timeout exceed an outer one, or inner services keep working uselessly after the client has gone.
- **Propagate the deadline**: gRPC has deadlines built in; for HTTP pass a header (e.g. `X-Request-Deadline`) and compute the remaining time.
- **Connect timeout** short (~500ms), **read timeout** from the dependency's p99 plus margin.
- **Retry at one layer only**: 4 layers each retrying 3 times → 3⁴ = 81 calls hit the bottom (retry storm). Retry with exponential backoff + jitter, a retry budget, and only for idempotent operations.

### Isolating failure (Resilience4j)
```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner", type = Bulkhead.Type.SEMAPHORE) // at most 20 concurrent calls
@TimeLimiter(name = "partner")
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```
The bulkhead caps concurrent calls to the partner so only that feature fails; the circuit breaker opens when the error/slow-call rate crosses a threshold so you fail fast; the fallback returns cached data or a degraded response.

## Tips & follow-ups

- Follow-up: do virtual threads (Java 21) solve this? They make threads cheap, but connection pools, memory and the dependency itself still saturate — you still need timeouts and bulkheads.
- Senior point: question the synchronous chain — move steps that don't need an immediate result to async/events.
- Metrics to have: p99 latency per dependency, circuit breaker state, pool utilisation.
- **Common misconception:** long timeouts are the safe choice. Long timeouts are exactly what turns a slow dependency into a system-wide outage.
