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

Run the calls on a dedicated bounded executor and set timeouts on the HTTP client. Optional branches fall back to a default when they fail, and the whole request has one deadline.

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

## 1. The `recs` branch returns an empty list after 300 ms

A product page needs the user, the price and some recommendations. Without the user or the price there is no page, but it still works without recommendations. So when `recs` fails or takes over 300 ms it returns an empty list, and the whole page waits at most 2 seconds.

```java
var user  = supplyAsync(() -> userApi.get(id), ioPool);
var price = supplyAsync(() -> priceApi.get(id), ioPool);
var recs  = supplyAsync(() -> recApi.get(id), ioPool)
    .completeOnTimeout(List.of(), 300, MILLISECONDS)   // late: empty
    .exceptionally(e -> List.of());                    // failed: empty too
return allOf(user, price, recs)
    .thenApply(v -> new Page(user.join(), price.join(), recs.join()))
    .orTimeout(2, SECONDS).join();
```

## 2. `orTimeout` does not return the thread to the pool

After 2 seconds `orTimeout` completes the future with a `TimeoutException` and the caller gets the error. The `ioPool` thread is still stuck in the HTTP call, because `CompletableFuture` never interrupts a thread. With 20 threads in the pool, 20 hanging calls use it up.

To get the thread back, set the connect and read timeouts on the HTTP client itself, shorter than the 2-second deadline.

## 3. A bulkhead and circuit breaker for the service that hangs

If all three services share a pool, the one that hangs takes the threads the other two need. Give it its own pool or `Semaphore`, which is called a bulkhead. Add a circuit breaker so that after repeated failures requests fail at once instead of waiting out the timeout. Time each branch to see which one slows the page.

## Follow-up questions

- **Is there a neater way in Java 21+?** Virtual threads let you write plain blocking code; structured concurrency is still a preview in Java 25.
- **Why not the common pool?** The whole application shares it, and a few blocking I/O calls can take it over.
- **Trap:** If `orTimeout(2, SECONDS)` is your only timeout, the pool still runs dry when the other service hangs. The future ends, but the thread hasn't come back.
