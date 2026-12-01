---
title: "Your API calls three services in parallel and one occasionally hangs. How do you design it?"
level: senior
access: pro
order: 430
subtopic: async-virtual-threads
tags: [completablefuture, timeout, resilience]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, thread-pool-sizing, java-virtual-threads, timeout-budget-sync-service-calls, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "You call `cf.orTimeout(2, SECONDS)` on an HTTP call that sometimes hangs, but the HTTP client has no read timeout. What happens after 2 seconds?"
  options:
    - "The HTTP call is cancelled and the thread returns to the pool at once"
    - "The JVM interrupts the running thread, so the socket gets closed"
    - "The future completes with `TimeoutException`, but the thread stays busy"
    - "Nothing: `orTimeout` only takes effect when someone calls `get()`"
  answer: 2
  why: "`orTimeout` only completes the future exceptionally; it does not stop the work underneath, so the thread is held until the call ends. To free the thread, set connect/read timeouts on the HTTP client itself."
---

## Short answer

Run the three calls on a **dedicated bounded executor**, set a **timeout in the HTTP client** for each branch, let **optional branches degrade** to a default value, and wrap the whole request in a **total time budget**. A branch that often hangs also gets a **bulkhead + circuit breaker**.

```mermaid
flowchart TD
  R["Request<br/>total budget 1 s"] --> P["Dedicated bounded executor"]
  P --> U["user, price: required"]
  P --> C["recs: can degrade"]
  U -->|"error or timeout"| F["Fail the whole request"]
  C -->|"over 300 ms"| D["Return empty list"]
  U --> M["Combine into Page"]
  C --> M
```

**3 points to say:**

1. **Timeout in the HTTP client** (connect/read): `orTimeout` only completes the future exceptionally; **the thread stays busy** until the call ends.
2. Separate **required branches** from **degradable ones** (`completeOnTimeout`, `exceptionally` return a default), all inside the **total budget**.
3. A dependency that hangs needs a **bulkhead** (its own pool or `Semaphore`) and a **circuit breaker** to fail fast instead of dragging the service down.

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

## Follow-up questions

- **What timeout value?** The dependency's p99 plus a margin; the total must be below the timeout of whoever calls you.
- **Degrade vs fail?** Degrading returns partial data, failing returns an error; agree with product on which branches may degrade.
- **Trap:** "`orTimeout` frees the thread." No, it only stops waiting; the resources are still held.
