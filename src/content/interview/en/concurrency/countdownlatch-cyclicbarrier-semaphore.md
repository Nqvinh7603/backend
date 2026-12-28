---
title: "How do CountDownLatch, CyclicBarrier and Semaphore differ? Give backend examples?"
level: mid
access: pro
order: 330
subtopic: thread-pools
tier: extended
tags: [synchronizer, semaphore, latch]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics, completablefuture-vs-future]
quiz:
  question: "A partner API accepts at most 20 concurrent requests from your service, and the service runs on virtual threads. What do you use to enforce the limit?"
  options:
    - "`Semaphore(20)`, `tryAcquire` with a timeout and `release()` in `finally`"
    - "`CountDownLatch(20)`, with each request calling `countDown()` when done"
    - "`CyclicBarrier(20)`, letting calls go only once 20 threads are waiting"
    - "Nothing: virtual threads limit the number of concurrent calls themselves"
  answer: 0
  why: "A `Semaphore` hands out permits, so it caps how many enter at once, virtual threads included. A latch only waits once for a count to reach 0, and a barrier makes threads wait for each other rather than limiting them."
  wrong:
    - "A latch counts down to 0 once and then stays open. It has no permits to return, so it limits nobody."
    - "A barrier waits until 20 threads gather, then releases the group. Fewer than 20 wait forever, and groups can overlap."
    - "Virtual threads are cheap, so you can have thousands of them, meaning thousands of concurrent calls unless you limit them."
---

## Short answer

`CountDownLatch` waits until a counter reaches 0 and works once. `CyclicBarrier` makes N threads wait for each other, then continue together. `Semaphore` hands out permits to limit how many threads enter at once.

```mermaid
flowchart TD
  Q["Coordinate threads?"] -->|"wait for N tasks, once"| L["CountDownLatch"]
  Q -->|"N threads wait together"| B["CyclicBarrier"]
  Q -->|"cap concurrent entries"| S["Semaphore"]
  L --> L2["Wait for cache warm-up"]
  S --> S2["At most 20 calls<br/>to partner API"]
```

**3 points to say:**

1. Backends use `Semaphore` the most.
2. Always use the timeout version.
3. Put `release()` in `finally`.

## 1. `CountDownLatch` and `CyclicBarrier` are both for waiting

At startup a service loads three caches on three threads. The main thread calls `latch.await(30, SECONDS)`, and each loader calls `countDown()` when it finishes. Once the counter goes from 3 to 0, the service starts taking requests. An open latch can't be closed again.

`CyclicBarrier` suits a job that computes in rounds. Four threads split the data, and whichever finishes round 1 calls `barrier.await()` to wait for the other three; round 2 starts when all four are there. The barrier is reusable for later rounds.

## 2. `Semaphore(20)` allows at most 20 calls to the partner

```java
Semaphore permits = new Semaphore(20);
if (!permits.tryAcquire(100, MILLISECONDS)) throw new BusyException();
try { return partnerApi.call(); }
finally { permits.release(); }
```

While 20 calls are running, the 21st waits up to 100 ms and then reports busy. Without the `finally`, every API error loses a permit, and after 20 errors no request can get through.

## 3. Virtual threads have no pool to limit calls for you

A 200-thread pool also happened to cap concurrent calls at 200. On virtual threads every request gets a new thread, so thousands of calls can reach the partner together. DB connections are still capped by the connection pool, but for a partner API you have to add the `Semaphore` yourself.

A `Semaphore` only counts inside one JVM. Three instances with 20 permits each can send the partner 60 calls.

## Follow-up questions

- **Do modern codebases still need latches?** Less so; waiting for several tasks usually uses `CompletableFuture.allOf`.
- **What if you call `release()` too often?** The permit count grows past 20 and the limit no longer holds.
- **Trap:** A latch or barrier won't cap concurrent requests, because it only makes threads wait. Use a `Semaphore`.
