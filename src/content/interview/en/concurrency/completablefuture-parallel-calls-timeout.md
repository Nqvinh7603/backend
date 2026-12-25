---
title: "Your API calls three services in parallel and one occasionally hangs. How do you design it?"
level: senior
access: max
order: 450
subtopic: async-virtual-threads
tier: extended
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
  wrong:
    - "`orTimeout` only puts an error into the future. The thread stays stuck in the HTTP call until it ends by itself."
    - "`CompletableFuture` never interrupts a thread, not even with `cancel(true)`. The socket stays open."
    - "After 2 seconds the future is completed with the error and dependent stages run, whether or not anyone calls `get()`."
---

## Short answer

Run the calls on a **dedicated bounded executor**, set **timeouts on the HTTP client itself**, let **optional branches fall back to a default** on failure, and keep a **total time budget**.

```mermaid
flowchart TD
  R["Request<br/>total budget 2 s"] --> P["Dedicated bounded executor"]
  P --> U["user, price: required"]
  P --> C["recs: can degrade"]
  U -->|"error or timeout"| F["Fail the whole request"]
  C -->|"over 300 ms"| D["Return empty list"]
  U --> M["Combine into Page"]
  C --> M
```

**3 points to say:**

1. `orTimeout` does not stop the underlying call.
2. A broken optional branch returns a default.
3. Branches that hang need a bulkhead and a circuit breaker.

## 1. What does the code look like?

Like ordering from three restaurants at once: the main course must arrive, a late dessert is skipped, and the whole meal waits at most 2 seconds.

```java
var user = supplyAsync(() -> userApi.get(id), ioPool);
var recs = supplyAsync(() -> recApi.get(id), ioPool)
    .completeOnTimeout(List.of(), 300, MILLISECONDS);   // optional: empty if late
return user.thenCombine(recs, Page::new).orTimeout(2, SECONDS).join();
```

## 2. Why isn't a CompletableFuture timeout enough?

`orTimeout` only marks the future as failed; the HTTP call keeps running and **holds the thread** until it ends. To free the thread, set connect/read timeouts on the HTTP client.

## 3. How do you protect against a branch that hangs?

- **Bulkhead**: a separate pool or `Semaphore` for that dependency, so a hang can't eat all shared threads.
- **Circuit breaker**: after repeated failures, open the circuit and fail fast instead of waiting.
- Log and time each branch.

## Follow-up questions

- **Is there a neater way in Java 21+?** Virtual threads let you write plain blocking code; structured concurrency is still a preview in Java 25.
- **Why not the common pool?** Blocking I/O would take over the pool the whole application shares.
- **Trap:** "`orTimeout(2s)` gives the thread back after 2 seconds." Only the future ends; the thread stays stuck in the call.
