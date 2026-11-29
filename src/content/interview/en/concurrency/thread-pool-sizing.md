---
title: "How do you choose the size and configuration of a production thread pool?"
level: mid
access: pro
order: 330
subtopic: thread-pools
tags: [thread-pool, performance, capacity]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread]
related: [executorservice-thread-pool-basics, java-virtual-threads, process-vs-thread-java]
---

## Short answer

**CPU-heavy work**: about **the number of cores** (N or N+1). **Mostly I/O-waiting work**: `N × (1 + wait time / compute time)`, or by **Little's Law**: threads ≈ throughput × latency. That number is only **a starting point**: cap it by **the resources behind it** (DB connection pool, partner rate limits) and tune with load tests. Always use **a bounded queue** and an explicit **rejection policy**.

## 1. A worked example?

- You need **200 req/s**, each waiting **50 ms** on the DB.
- Threads busy at once ≈ `200 × 0.05 = 10`; with 50% headroom, **15**.
- But if Hikari has only **10 connections**, threads 11 and up **just wait for a connection**.

## 2. Why not `Executors.newFixedThreadPool`/`newCachedThreadPool`?

| Factory | Problem | Consequence under overload |
|---|---|---|
| `newFixedThreadPool` | an unbounded `LinkedBlockingQueue` | tasks pile up until OOM, latency grows without bound |
| `newCachedThreadPool` | max threads `Integer.MAX_VALUE` | thousands of threads, `unable to create native thread` |

```java
new ThreadPoolExecutor(16, 32, 60, SECONDS,
    new ArrayBlockingQueue<>(500),
    namedFactory("report-"),
    new ThreadPoolExecutor.CallerRunsPolicy());   // backpressure
```

## 3. How do containers affect it?

- **`availableProcessors()`** follows the container's CPU limit.
- **40% average CPU but bursty p99 spikes**: often **CFS throttling**: too many threads burn the whole quota early in a 100 ms period and get frozen for the rest.
- **A high load average** on Linux doesn't mean CPU shortage: it counts threads waiting on I/O (state D); also look at CPU utilization and the run queue.

## 4. How do you operate a pool?

- **Bulkheads**: separate pools per kind of work, so one slow dependency can't take every thread.
- **Measure**: active count, queue size, time waiting in the queue, rejections; alert on them.
- **Java 21, I/O-bound**: consider virtual threads, limiting concurrency with a `Semaphore` instead of thread count.

## Summary

- CPU-bound: ~cores. I/O-bound: Little's Law.
- Cap by the resources behind it (DB pool, rate limits).
- No unbounded factories; a bounded queue + rejection policy.
- Containers: watch out for CFS throttling.

## Follow-up questions

- **What does `CallerRunsPolicy` do?** Runs the task on the submitting thread when the pool is full, slowing the producer: a form of backpressure.
- **Why separate pools per dependency?** So a hanging dependency only fills its own pool.
- **Trap:** "A bigger pool means more throughput." If the DB is the bottleneck, more threads just move the queue elsewhere and make the DB worse.
