---
title: "Throughput stops at 800 req/s while the service's CPU is at 40%. How do you investigate?"
level: senior
access: max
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
  wrong:
    - "New threads wait for a connection just like the old ones, so the queue in front of the pool only grows."
    - "A load generator is suspect only when it is too weak. Here the numbers agree: 800 × 0.05 s is exactly 40 connections."
    - "CPU is at 40%, so requests are not waiting for CPU. More cores do not create more connections."
---

## Short answer

Rule out the load generator first. Then use Little's law to work out how many requests run at once and find where they are waiting.

```mermaid
flowchart TD
  S["800 req/s, CPU 40%"] --> G["Is the load generator the limit?"]
  G -->|"no"| L["Little: concurrency =<br/>throughput × latency"]
  L --> P["Compare with pool sizes"]
  P --> Q["Where is a queue growing?"]
```

**3 points to say:**

1. Low CPU, flat throughput: requests are waiting.
2. Concurrency = throughput × latency, compared with each pool.
3. Look for queues: DB pool, HTTP pool, locks, downstream services.

## 1. Little's law: 800 req/s × 50 ms = 40 concurrent requests

Say each request takes 50 ms and holds a DB connection the whole time. At 800 req/s there are on average 800 × 0.05 = 40 requests in progress. If the DB pool also has exactly 40 connections, it is fully used.

Add more load and new requests have to wait for a connection. Latency rises, throughput stays at 800, and the CPU is idle because waiting threads don't use it.

## 2. Checking each place a queue can form

Check the load generator first, because if it is the problem every later measurement is meaningless:

1. Load generator: if k6 or Gatling runs out of CPU or bandwidth, 800 is its own limit.
2. Connection pool: `hikaricp.connections.pending` staying above 0 means there aren't enough connections.
3. Locks in code: take a few thread dumps seconds apart and look for many threads `BLOCKED` on the same line.
4. Kubernetes: a container can be throttled in short periods even when its average CPU is only 40%.

## 3. Shortening connection hold time before growing the pool

If each request held its connection for only 25 ms, the same 40 connections could carry up to 40 / 0.025 = 1,600 req/s. Getting there means tuning queries and moving HTTP calls outside the transaction.

Growing the pool also works, but only if the DB has room; otherwise the queue moves from the application to the DB. Change one thing at a time, then measure again.

## Follow-up questions

- **Do virtual threads fix it?** They remove the limit on threads, but requests still wait at the DB pool.
- **How do you spot CPU throttling?** The metric `container_cpu_cfs_throttled_periods_total` rises.
- **Trap:** Seeing spare CPU and adding instances. When the bottleneck is the DB or a shared lock, new instances only send more requests into the same queue.
