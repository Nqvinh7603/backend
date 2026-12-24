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

**CPU-heavy work**: about **the number of cores**. **I/O-waiting work**: by **Little's Law**, threads ≈ requests per second × time per request. That's only **a starting point**: cap it by **the resources behind it**.

```mermaid
flowchart TD
  K{"Kind of work?"} -->|"CPU-heavy"| C["≈ core count, N or N+1"]
  K -->|"waits on I/O"| L["Little's Law<br/>throughput × latency"]
  L --> X["Cap by DB pool,<br/>partner rate limit"]
  C --> T["Load test, measure, tune"]
  X --> T
```

**3 points to say:**

1. The pool can't exceed the DB pool.
2. A bounded queue with a clear rejection policy.
3. Tune it with load tests.

## 1. Let's work an example.

Like a restaurant with 10 tables (10 DB connections): hire 100 waiters and 90 of them just stand around waiting for a table.

- 200 requests/s × 0.05 s = **10** busy threads, plus 50% headroom is 15.
- Hikari has only **10** connections, so thread 11 onward just queue for a connection.
- Growing the pool to 100 adds no throughput, only more waiting threads.

## 2. Why avoid `Executors.newFixedThreadPool`?

Its queue is unbounded: under load tasks pile up, memory grows and latency rises silently. Use a `ThreadPoolExecutor` with a bounded queue and a rejection policy.

## 3. How do containers affect it?

A container's CPU limit throttles threads in bursts: average CPU looks low while p99 spikes. Size CPU threads by the cores the container actually gets.

## Follow-up questions

- **How do you operate a pool?** Measure queue size, wait time and rejected tasks.
- **Separate pools per kind of work?** Yes (bulkhead): slow work can't eat all the threads of fast work.
- **Trap:** "A bigger pool is always faster." Extra threads just fight over the resources behind them.
