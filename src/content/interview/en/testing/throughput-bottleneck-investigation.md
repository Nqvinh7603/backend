---
title: "Throughput stops at 800 req/s while the service's CPU is at 40%. How do you investigate?"
level: senior
access: pro
order: 320
subtopic: performance-tests
tags: [performance, bottleneck, troubleshooting]
posts: [performance-test-load-stress-soak]
related: [load-stress-soak-test-types, p99-latency-vs-average]
quiz:
  question: "Throughput is stuck at 800 req/s, latency 50 ms, CPU 40%; each request holds one DB connection for its whole duration, and the pool has 40. What is the sound conclusion?"
  options:
    - "CPU has headroom, so more server threads will raise throughput"
    - "800 × 0.05 = 40 concurrent requests = DB pool size: the pool is the limit"
    - "The load generator is too strong, so these numbers cannot be trusted"
    - "50 ms latency is too high, so the service needs more CPU cores"
  answer: 1
  why: "By Little's Law, concurrent requests = 800 × 0.05 s = 40, matching the pool size, so requests are queuing for a connection. Low CPU means waiting, not computing; more threads only lengthen the queue."
---

## Short answer

Low CPU with flat throughput means requests are **waiting**, not computing. Rule out the **load generator** first, then use **Little's law** to find the **resource whose queue is growing**.

```mermaid
flowchart TD
  S["800 req/s, CPU 40%"] --> G["Is the load generator the limit?"]
  G -->|"no"| L["Little: concurrency =<br/>throughput × latency"]
  L --> P["Compare with pool sizes"]
  P --> Q["Where is a queue growing?"]
```

**3 points to say:**

1. Low CPU, flat throughput: requests are **waiting**; **rule out the load generator** first.
2. **Little's law**: concurrent requests = throughput × latency, **compared with each pool's size**.
3. Look for queues: **DB connection pool**, HTTP client pool, server thread pool, locks, slow downstream services, throttling.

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

## Follow-up questions

- **Do virtual threads solve it?** They remove the thread-pool limit, but the bottleneck moves to the DB connection pool.
- **How do you present it well?** As a process with a hypothesis and evidence at each step, not guesswork.
- **Spotting CPU throttling?** The `container_cpu_cfs_throttled_periods_total` metric rising.
- **Trap:** "With spare CPU, more instances mean more throughput." If the bottleneck is the DB or a shared lock, more instances just lengthen the queue behind it.
