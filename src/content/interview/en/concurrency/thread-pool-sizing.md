---
title: "How do you choose the size and configuration of a production thread pool?"
level: mid
access: pro
order: 330
subtopic: thread-pools
tags: [thread-pool, performance, capacity]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread]
related: [executorservice-thread-pool-basics, java-virtual-threads, process-vs-thread-java]
quiz:
  question: "An endpoint gets 200 req/s, each request holds a DB connection for about 50 ms, and Hikari has 10 connections. What if you raise the thread pool from 15 to 100?"
  options:
    - "Throughput rises almost 7x because more threads work in parallel"
    - "Latency drops because work is split across threads, each doing less"
    - "Little changes: thread 11 onwards just waits for a connection"
    - "CPU hits 100% because threads waiting on I/O still burn CPU"
  answer: 2
  why: "By Little's Law only about 200 × 0.05 = 10 threads are busy, and the DB has just 10 connections, so extra threads only queue for the pool. Size the pool by the resource behind it."
---

## Short answer

**CPU-heavy work**: about **the core count**; **I/O-bound work**: use **Little's Law**, threads ≈ throughput × latency. That number is only a **starting point**: cap it by the **resources behind it** and tune with load tests.

```mermaid
flowchart TD
  K{"Kind of work?"} -->|"CPU-heavy"| C["≈ core count, N or N+1"]
  K -->|"waits on I/O"| L["Little's Law<br/>throughput × latency"]
  L --> X["Cap by DB pool,<br/>partner rate limit"]
  C --> T["Load test, measure, tune"]
  X --> T
```

**3 points to say:**

1. Example: **200 req/s × 50 ms = 10** busy threads, plus 50% headroom is 15; but with only **10 Hikari connections**, thread 11 onward just waits.
2. Avoid `newFixedThreadPool`/`newCachedThreadPool`: use a **bounded queue** + an explicit **rejection policy**, and separate **bulkheads** per kind of work.
3. In containers, watch for **CFS throttling**: low average CPU but p99 spikes in bursts.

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

## Follow-up questions

- **What does `CallerRunsPolicy` do?** Runs the task on the submitting thread when the pool is full, slowing the producer: a form of backpressure.
- **Why separate pools per dependency?** So a hanging dependency only fills its own pool.
- **Trap:** "A bigger pool means more throughput." If the DB is the bottleneck, more threads just move the queue elsewhere and make the DB worse.
