---
title: "How do CountDownLatch, CyclicBarrier and Semaphore differ? Give backend examples?"
level: mid
access: free
order: 90
tags: [synchronizer, semaphore, latch]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics, completablefuture-vs-future]
---

## Short answer

`CountDownLatch` lets one or more threads wait until a counter reaches zero; it's single-use. `CyclicBarrier` makes a fixed group of threads wait for each other at a point and then continue together; it's reusable. `Semaphore` limits how many threads may enter a section at once via permits. In backend code, `Semaphore` is the most common: capping concurrent calls to a dependency.

## Deep dive

| | Who waits | Reusable | Example |
|---|---|---|---|
| `CountDownLatch` | Threads waiting for N events | No | Wait for 3 cache warm-ups before taking traffic |
| `CyclicBarrier` | N threads wait for each other | Yes | Load test: N threads start each round together |
| `Semaphore` | Threads acquiring permits | Yes | At most 20 concurrent requests to a partner API |

```java
Semaphore partner = new Semaphore(20);
if (!partner.tryAcquire(100, TimeUnit.MILLISECONDS)) throw new TooBusyException();
try { return client.call(); } finally { partner.release(); }
```

For "main thread waits for several tasks", modern code usually uses `invokeAll`, `CompletableFuture.allOf(...)` or structured concurrency instead of a hand-rolled latch. To run T1, T2, T3 in sequence, chained `join()` calls or a single-thread executor are enough.

`Phaser` is the general version: the number of parties can change and there are multiple phases.

## Tips & follow-ups

- With virtual threads, a `Semaphore` is the right way to limit access to a scarce resource, rather than limiting the thread count with a pool.
- Always use the timed versions (`await(timeout)`, `tryAcquire(timeout)`) so a failing party can't hang you forever.
- `release()` in `finally`; a Semaphore isn't owned by a thread, so extra releases increase the permit count.
- **Common misconception:** a `Semaphore(1)` is the same as a lock. It isn't reentrant and has no owner; any thread can release it.
