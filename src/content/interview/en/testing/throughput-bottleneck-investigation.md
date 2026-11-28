---
title: "Throughput stops at 800 req/s while the service's CPU is at 40%. How do you investigate?"
level: senior
access: pro
order: 110
tags: [performance, bottleneck, troubleshooting]
posts: [performance-test-load-stress-soak]
related: [load-stress-soak-test-types, workload-model-coordinated-omission, p99-latency-vs-average]
---

## Short answer

Low CPU with flat throughput means requests are **waiting**, not computing. Check in order: is the **load generator** the bottleneck, then find **the resource whose queue is growing**: the DB connection pool, the HTTP client pool, the server thread pool, a lock, or a slow downstream service. **Little's law** narrows it fast: requests in flight = throughput × latency, compared against each pool size.

## 1. What do you rule out first?

**The load generator and the network**: CPU/network on the k6/Gatling machine, `dropped_iterations`, file-descriptor limits, bandwidth, the load balancer. Many "bottlenecks" live here.

## 2. How does Little's law help?

- 800 req/s × 250 ms = **200 concurrent requests**. With Tomcat `max-threads=200`, the pool is full; new requests queue.
- Each request holds a DB connection for 50 ms with Hikari `maximum-pool-size=10`: at most **10 / 0.05 = 200 per second** per instance.

## 3. Where do you look for queues?

- **Pools**: `hikaricp.connections.pending`, `hikaricp.connections.usage`; the HTTP client pool (Apache HttpClient defaults to just 5 connections per route); `executor.queued`.
- **Locks**: take a few thread dumps seconds apart; many threads `BLOCKED` on one monitor or `WAITING` in `getConnection` are clues. JFR/async-profiler in **wall-clock** mode (not CPU) shows where time is spent waiting.
- **Downstream**: distributed traces show how much of each request is DB or dependency spans; check the DB for lock waits, slow queries, connection exhaustion.
- **Environment**: **CPU throttling** from Kubernetes limits (40% on average but squeezed every 100 ms period), GC pauses, synchronous logging.

## 4. How do you fix it?

- Grow a pool **only if the resource behind it has headroom**.
- More effective: **hold resources for less time** (faster queries, no HTTP inside transactions), add timeouts, caching, or move I/O to virtual threads.
- **Change one variable at a time**, then measure again.

## Summary

- Low CPU, flat throughput: requests are waiting.
- Rule out the load generator first.
- Little's law: concurrency = throughput × latency, compared with pools.
- Find the queue: pools, locks, downstream, throttling.

## Follow-up questions

- **Do virtual threads solve it?** They remove the thread-pool limit, but the bottleneck moves to the DB connection pool.
- **How do you present it well?** As a process with a hypothesis and evidence at each step, not guesswork.
- **Spotting CPU throttling?** The `container_cpu_cfs_throttled_periods_total` metric rising.
- **Trap:** "With spare CPU, more instances mean more throughput." If the bottleneck is the DB or a shared lock, more instances just lengthen the queue behind it.
