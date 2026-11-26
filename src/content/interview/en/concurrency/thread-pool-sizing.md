---
title: "How do you choose the size and configuration of a production thread pool?"
level: mid
access: pro
order: 110
tags: [thread-pool, performance, capacity]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread]
related: [executorservice-thread-pool-basics, java-virtual-threads, process-vs-thread-java]
---

## Short answer

CPU-bound work: about the number of cores (N or N+1). Mostly I/O-bound work: `N × (1 + wait time / compute time)`, or by Little's Law `threads ≈ throughput × latency`. That number is only a starting point; cap it by downstream resources (DB connection pool, partner rate limits) and tune with load tests. Always use a bounded queue and an explicit rejection policy.

## Deep dive

Example: you need 200 req/s and each request waits 50 ms on the DB → about `200 × 0.05 = 10` threads busy at once; add 50% headroom and you get 15. But if Hikari has only 10 connections, the 11th thread onward just waits for a connection.

**Why not `Executors.newFixedThreadPool`/`newCachedThreadPool` in production**:
- `newFixedThreadPool` uses an unbounded `LinkedBlockingQueue`: under overload tasks pile up until OOM and latency grows without limit.
- `newCachedThreadPool` has max threads `Integer.MAX_VALUE`: a spike creates thousands of threads and `unable to create native thread`.

```java
new ThreadPoolExecutor(16, 32, 60, SECONDS,
    new ArrayBlockingQueue<>(500),
    namedFactory("report-"),
    new ThreadPoolExecutor.CallerRunsPolicy()); // backpressure
```

**The environment matters**: in a container, `availableProcessors()` follows the CPU limit. A pod averaging 40% of its CPU limit with bursty p99 spikes is usually CFS throttling: too many threads running at once burn the quota early in a 100 ms period and are frozen for the rest. A high load average on a many-core box doesn't necessarily mean CPU starvation, because on Linux it also counts threads in uninterruptible I/O (D state); check CPU utilization and the run queue too.

## Tips & follow-ups

- Separate pools per kind of work (bulkhead) so one slow dependency can't take every thread in the service.
- Measure active count, queue size, time spent queued and rejections; alert on them.
- For I/O-bound work on Java 21, consider virtual threads and limit concurrency with a `Semaphore` instead of the thread count.
- **Common misconception:** a bigger pool means more throughput. If the DB is the bottleneck, more threads only move the queue elsewhere and make the DB worse.
