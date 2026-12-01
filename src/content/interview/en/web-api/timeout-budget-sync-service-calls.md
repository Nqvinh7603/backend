---
title: "A request crosses a chain of 4 synchronous services — how do you set timeouts so one slow dependency can't take everything down?"
level: senior
access: pro
order: 430
subtopic: failure-handling
tags: [timeout, resilience, microservices]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [what-happens-when-calling-https-url, server-overload-502-503-504, idempotency-key-rest-api, timeout-retry-backoff-jitter]
quiz:
  question: "A chain of 4 services calls synchronously, and each layer tries up to 3 times on error. If the bottom service is slow, how many calls can it get for one request?"
  options:
    - "12 calls"
    - "81 calls"
    - "4 calls"
    - "3 calls"
  answer: 1
  why: "Retries multiply through the layers: 3 × 3 × 3 × 3 = 81, not added up to 12. So retry at exactly one layer, with backoff and jitter."
---

## Short answer

Set a **total deadline at the edge** (say 2s) and **propagate it down the chain** so each layer uses only the time left; **inner timeouts are always shorter than outer ones**. A slow dependency is dangerous because it **holds threads and connections**, so the service stops serving even unrelated requests.

```mermaid
flowchart TD
  G["gateway 2s"] -->|"1.8s"| A["service A"]
  A -->|"1.2s"| B["service B"]
  B -->|"800ms"| C["service C"]
  C -.->|"slow partner"| X["threads held, pool drained"]
  X --> P["bulkhead, circuit breaker,<br/>fallback"]
```

**3 points to say:**

1. Budget from the outside in, **propagate the deadline** (built into gRPC, a header for HTTP); short connect timeout, **read timeout from p99**.
2. Isolate with a **bulkhead** (separate pool), a **circuit breaker** to fail fast, and a **fallback** serving cached data.
3. **Retry at exactly one layer**, with backoff and jitter: 4 layers retrying 3 times each means **81 calls** hitting the bottom.

## 1. Why does one slow partner API take the service down?

Tomcat has **200 threads**. The partner API goes from 100ms to 30s; at 50 requests/second calling it, all 200 threads are waiting after **4 seconds**. Health checks and every other endpoint queue up, the LB marks the instance dead: **cascading failure**.

## 2. How do you design the timeouts?

- **Budget from the outside in**: gateway 2s → A 1.8s → B 1.2s → C 800ms. An inner layer with a longer timeout keeps working uselessly after the client has given up.
- **Propagate the deadline**: gRPC has it built in; over HTTP pass a header (e.g. `X-Request-Deadline`) and compute the remaining time.
- **Short connect timeout** (~500ms); **read timeout** from the dependency's p99 plus a margin.
- **Retry at one layer**: 4 layers each retrying 3 times → **3⁴ = 81 calls** at the bottom (a retry storm). How to retry correctly (backoff, jitter, retry budget) is in [Timeout, retry, backoff and jitter](/en/interview/microservices/timeout-retry-backoff-jitter/).

## 3. Isolating failures with Resilience4j?

```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner", type = Bulkhead.Type.SEMAPHORE)   // at most 20 concurrent calls
@TimeLimiter(name = "partner")
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```

- **Bulkhead**: caps concurrent calls to the partner, so only that feature fails.
- **Circuit breaker**: opens when the error/slow rate crosses a threshold, failing fast.
- **Fallback**: returns cached data or a degraded state.

## Follow-up questions

- **Do virtual threads (Java 21+) solve it?** They make threads cheap, but connection pools, memory and the dependency still run out; you still need timeouts and bulkheads.
- **Can you avoid synchronous calls?** Use async/events for steps that don't need an immediate result.
- **Metrics to have?** p99 latency per dependency, circuit-breaker state, pool usage.
- **Trap:** "Long timeouts to be safe." Long timeouts are exactly what turns a slow dependency into a system-wide outage.
