---
title: "How do CountDownLatch, CyclicBarrier and Semaphore differ? Give backend examples?"
level: mid
access: free
order: 320
subtopic: thread-pools
tags: [synchronizer, semaphore, latch]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics, completablefuture-vs-future]
---

## Short answer

**`CountDownLatch`** lets threads wait until **a counter reaches 0**, single use. **`CyclicBarrier`** lets **a fixed group of threads wait for each other** at a point and then proceed together, reusable. **`Semaphore`** **limits how many threads enter a region at once** with a number of permits. In backends, `Semaphore` is the most common, used to **cap concurrent calls to a dependency**.

## 1. How do the three differ?

| Tool | Who waits | Reusable | Example |
|---|---|---|---|
| `CountDownLatch` | threads waiting for N events | No | wait for 3 caches to warm up before taking traffic |
| `CyclicBarrier` | N threads waiting for each other | Yes | load simulation: N threads start together each round |
| `Semaphore` | threads requesting permits | Yes | at most 20 concurrent requests to a partner API |

## 2. How do you use a `Semaphore`?

```java
Semaphore partner = new Semaphore(20);
if (!partner.tryAcquire(100, TimeUnit.MILLISECONDS)) throw new TooBusyException();
try { return client.call(); } finally { partner.release(); }
```

- **With a timeout**: never hang forever on a slow dependency.
- **`release()` in `finally`**: a Semaphore isn't tied to a thread, so extra releases **increase the permit count**.

## 3. Does modern code still need latches?

Less often:
- **A main thread waiting for many tasks**: `invokeAll`, `CompletableFuture.allOf(...)` or structured concurrency.
- **Running T1, T2, T3 in sequence**: chained `join()`s or a single-thread executor is enough.
- **A changing number of parties, several phases**: `Phaser`, the more general tool.

## 4. What about virtual threads?

Virtual threads are cheap, so you no longer limit concurrency through pool size. **`Semaphore` is the right way** to limit access to scarce resources (the DB, partner APIs).

## Summary

- Latch: wait for N events, once.
- Barrier: N threads wait for each other, reusable.
- Semaphore: limit how many enter at once.
- Always use the timeout versions; `release()` in `finally`.

## Follow-up questions

- **What does `CyclicBarrier` offer that a latch doesn't?** A barrier action that runs when everyone arrives, and an automatic reset for the next round.
- **Why always the timeout versions?** `await(timeout)`, `tryAcquire(timeout)` avoid hanging forever when one side fails.
- **Trap:** "`Semaphore(1)` is exactly a lock." It is neither reentrant nor owned; another thread can release it.
