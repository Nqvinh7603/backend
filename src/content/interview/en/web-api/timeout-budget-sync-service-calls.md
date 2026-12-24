---
title: "A request crosses a chain of 4 synchronous services — how do you set timeouts so one slow dependency can't take everything down?"
level: senior
access: max
order: 430
subtopic: failure-handling
tags: [timeout, resilience, microservices]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [what-happens-when-calling-https-url, server-overload-502-503-504, idempotency-key-rest-api, timeout-retry-backoff-jitter]
quiz:
  question: "A client calls A → B → C → D synchronously; the client and every calling service try up to 3 times on error. If D is slow, how many calls can it get for one request?"
  options:
    - "12 calls"
    - "81 calls"
    - "4 calls"
    - "3 calls"
  answer: 1
  why: "Retries multiply through the layers: 3 × 3 × 3 × 3 = 81, not added up to 12. So retry at exactly one layer, with backoff and jitter."
  wrong:
    - "Attempts do not add up. Each attempt at one layer triggers 3 attempts at the layer below, so they multiply."
    - "4 is just the number of layers in the chain, before counting any retry."
    - "3 would hold only if the layer next to the bottom were the only one retrying. Here every layer tries 3 times."
---

## Short answer

Set a **total deadline at the edge** and **pass it down**, with **inner layers shorter than outer ones**. A slow dependency is dangerous because it **ties up threads and connections**.

```mermaid
flowchart TD
  G["gateway 2s"] -->|"1.8s"| A["service A"]
  A -->|"1.2s"| B["service B"]
  B -->|"800ms"| C["service C"]
  C -.->|"slow partner"| X["threads held, pool drained"]
  X --> P["bulkhead, circuit breaker,<br/>fallback"]
```


**3 points to say:**

1. Split the time budget from the outside in.
2. Bulkhead, circuit breaker, fallback.
3. Retry at one layer only.

## 1. Why does one slow API bring the whole service down?

Like one checkout jammed at the supermarket: customers spill into the other lanes and the whole shop clogs.

Tomcat has **200 threads**. A partner API goes from 100 ms to 30 seconds with 50 requests/second calling it: after **4 seconds** all 200 threads are waiting. Every other endpoint queues behind, health checks fail, the failure spreads.

## 2. How do you split timeouts?

- **From the outside in**: gateway 2 s → A 1.8 s → B 1.2 s → C 800 ms.
- **Short connect timeout** (~500 ms), **read timeout** based on the dependency's p99.
- **Retry at one layer**: 4 layers each retrying 3 times means **3⁴ = 81 calls** to the bottom.

## 3. How do you isolate failures?

```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner")        // cap concurrent calls
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```

- **Bulkhead**: only that feature fails, the rest keeps running.
- **Circuit breaker**: too many errors, cut off and fail fast.
- **Fallback**: return cached data.

## Follow-up questions

- **Do virtual threads fix it?** Not really; connection pools and the dependency still run dry, you still need timeouts.
- **Steps that don't need an answer right away?** Make them asynchronous through events.
- **Trap:** "Set long timeouts to be safe." Long timeouts turn one slow dependency into a system-wide outage.
