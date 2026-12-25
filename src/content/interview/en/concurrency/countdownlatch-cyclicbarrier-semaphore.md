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

**`CountDownLatch`**: wait until **a counter hits 0**, single use. **`CyclicBarrier`**: **N threads wait for each other**, then go together. **`Semaphore`**: **limits how many threads enter at once** with permits.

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

## 1. How do the three differ?

- **Latch** is a shop that opens once all 3 staff arrive, then it's done.
- **Barrier** is a hiking group: whoever reaches the rest stop first waits for everyone, then the next stretch starts.
- **Semaphore** is a 20-space car park: when full, the next car waits.

## 2. How do you use a `Semaphore`?

To cap concurrent calls to a partner API, even on virtual threads.

```java
Semaphore permits = new Semaphore(20);
if (!permits.tryAcquire(100, MILLISECONDS)) throw new BusyException();
try { return partnerApi.call(); }
finally { permits.release(); }
```

## 3. What about virtual threads?

Virtual threads are cheap, so no pool limits things for you anymore. Scarce resources (DB connections, partner APIs) must be capped yourself with a `Semaphore`.

## Follow-up questions

- **Do modern codebases still need latches?** Less so; waiting for several tasks usually uses `CompletableFuture.allOf`.
- **What if you `release()` too often?** The permit count grows and the limit breaks.
- **Trap:** "A latch or barrier can also cap concurrent requests." They only wait; limiting is `Semaphore`'s job.
