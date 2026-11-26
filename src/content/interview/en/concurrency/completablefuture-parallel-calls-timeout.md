---
title: "Your API calls three services in parallel and one occasionally hangs. How do you design it?"
level: senior
access: pro
order: 150
tags: [completablefuture, timeout, resilience]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, thread-pool-sizing, java-virtual-threads]
---

## Short answer

Use a dedicated bounded executor, set timeouts at the HTTP client level for each branch, separate required branches from ones you can degrade (return a default), and enforce an overall time budget for the request. The flaky dependency also needs a circuit breaker and a bulkhead so it can't drag down the whole service.

## Deep dive

```java
var user  = supplyAsync(() -> userClient.get(id), pool);            // required
var price = supplyAsync(() -> priceClient.get(id), pool);           // required
var recs  = supplyAsync(() -> recClient.get(id), pool)              // degradable
    .completeOnTimeout(List.of(), 300, MILLISECONDS)
    .exceptionally(ex -> List.of());

return allOf(user, price, recs)
    .orTimeout(1, SECONDS)                   // overall budget
    .thenApply(v -> new Page(user.join(), price.join(), recs.join()));
```

Points to make:
- **A CF timeout doesn't cancel the underlying call**: `orTimeout` only completes the future exceptionally; the thread stays busy until the HTTP call returns. So set connect/read timeouts on the client (RestClient, WebClient, Feign), not just on the CF.
- **Bulkhead**: a separate pool or `Semaphore` per dependency; a hanging service only fills its own share.
- **Circuit breaker** (Resilience4j): when the error/slow rate crosses a threshold, fail fast instead of waiting.
- **Retries** only for idempotent calls, with backoff, and within the overall budget.
- Propagate context (trace id, user) to pool threads.
- Measure latency per branch to see which one drives p99.

On Java 21+, the same design can be written with virtual threads and blocking code, or with structured concurrency so a failing required branch cancels the others.

## Tips & follow-ups

- Follow-up: "What timeout value?" → based on the dependency's p99 plus margin, and the total must be below your own caller's timeout.
- Senior signal: clearly distinguish degrade (partial data) from fail (error), and agree on it with product.
- **Common misconception:** `orTimeout` frees the thread. It just stops waiting; the resources are still held.
