---
title: "How do you choose the size and configuration of a production thread pool?"
level: mid
access: pro
order: 340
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
  wrong:
    - "The ceiling is 10 connections: 10 per 50 ms is about 200 req/s, the current load. More threads do not raise it."
    - "A request is not split across threads. It still spends the same time in the DB, and may wait longer for a connection."
    - "A thread waiting on I/O or for a connection is parked and uses no CPU."
---

## Short answer

For CPU-heavy work, use about as many threads as cores. For work that waits on I/O, use Little's Law: requests per second × time per request, then compare with the DB pool behind it.

```mermaid
flowchart TD
  K{"Kind of work?"} -->|"CPU-heavy"| C["≈ core count, N or N+1"]
  K -->|"waits on I/O"| L["Little's Law<br/>throughput × latency"]
  L --> X["Cap by DB pool,<br/>partner rate limit"]
  C --> T["Load test, measure, tune"]
  X --> T
```

**3 points to say:**

1. The DB pool is the ceiling; more threads can't raise it.
2. A bounded queue with a clear rejection policy.
3. Tune it with load tests.

## 1. Sizing the pool with Little's Law

An endpoint gets 200 requests per second, and each holds a connection for 50 ms. Multiply 200 by 0.05 and you get 10 threads busy at once; with 50% headroom, 15.

Now look at Hikari: 10 connections, each serving 20 requests a second, which is exactly 200. Raise the pool to 100 threads and you still get 200 requests per second, with 90 threads waiting for a connection. What needs fixing is the 50 ms query or the number of connections.

## 2. Setting a queue limit and a rejection policy

`Executors.newFixedThreadPool(15)` uses an unbounded queue. When tasks arrive faster than they finish they pile up, and nothing fails until an `OutOfMemoryError`. Build a `ThreadPoolExecutor` yourself, with an `ArrayBlockingQueue` of a set size and a rejection policy. `CallerRunsPolicy` makes the caller do the work, which slows the incoming load; `AbortPolicy` throws right away.

## 3. Sizing threads by the container's CPU limit

Kubernetes enforces the CPU limit in 100 ms periods, so a 2-CPU container gets 200 ms of CPU time per period. On a node with enough cores, 8 computing threads use up that in 25 ms and the whole container then stops for 75 ms. Requests caught in that gap are much slower, and p99 jumps. For CPU-heavy work, size the pool by the container's CPUs, here 2.

## Follow-up questions

- **How do you operate a pool?** Measure queue length, time spent in the queue and rejected tasks.
- **Separate pools per kind of work?** Yes (bulkhead), so slow work can't eat all the threads of fast work.
- **Trap:** Adding threads because things are slow. If the DB is the bottleneck you only lengthen the line, so measure the connection wait time first.
