---
title: "Your API calls three services in parallel and one occasionally hangs. How do you design it?"
level: senior
access: pro
order: 430
subtopic: async-virtual-threads
tags: [completablefuture, timeout, resilience]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, thread-pool-sizing, java-virtual-threads, timeout-budget-sync-service-calls, circuit-breaker-bulkhead-cascading-failure]
---

## Short answer

Use **a dedicated bounded executor**, set **timeouts at the HTTP client layer** for each branch, separate **mandatory branches** from **degradable ones** (that return a default), and keep **a total time budget** for the whole request. The branch that hangs needs **a circuit breaker and a bulkhead** so it can't drag the whole service down.

## 1. What does the code look like?

```java
var user  = supplyAsync(() -> userClient.get(id), pool);    // mandatory
var price = supplyAsync(() -> priceClient.get(id), pool);   // mandatory
var recs  = supplyAsync(() -> recClient.get(id), pool)      // degradable
    .completeOnTimeout(List.of(), 300, MILLISECONDS)
    .exceptionally(ex -> List.of());

return allOf(user, price, recs)
    .orTimeout(1, SECONDS)                                  // total budget
    .thenApply(v -> new Page(user.join(), price.join(), recs.join()));
```

## 2. Why isn't a CompletableFuture timeout enough?

`orTimeout` only **completes the future exceptionally**; **the thread stays occupied** until the HTTP call ends. You must set **connect/read timeouts on the client** (RestClient, WebClient, Feign), not just on the CF.

## 3. How do you protect against the hanging branch?

- **Bulkhead and circuit breaker**: a separate pool or `Semaphore` per dependency; fail fast once errors or slowness pass a threshold. The mechanics are in [How circuit breakers and bulkheads stop cascading failures](/en/interview/microservices/circuit-breaker-bulkhead-cascading-failure/).
- **Retry** only idempotent calls, and stay inside the total budget. Splitting the budget across services is in [Setting timeouts for a chain of services](/en/interview/web-api/timeout-budget-sync-service-calls/).
- **Propagate context** (trace id, user) to the pool's threads.
- **Measure latency per branch** to see which one drives p99 up.

## 4. Is there a simpler way on Java 21+?

- **Virtual threads** with blocking code, keeping the same timeout/bulkhead design.
- **Structured concurrency**: if a mandatory branch fails, the other branches are cancelled.

## Summary

- A dedicated bounded executor; HTTP client timeouts per branch.
- Separate mandatory from degradable branches.
- A total time budget for the request.
- Bulkhead + circuit breaker for flaky dependencies.

## Follow-up questions

- **What timeout value?** The dependency's p99 plus a margin; the total must be below the timeout of whoever calls you.
- **Degrade vs fail?** Degrading returns partial data, failing returns an error; agree with product on which branches may degrade.
- **Trap:** "`orTimeout` frees the thread." No, it only stops waiting; the resources are still held.
