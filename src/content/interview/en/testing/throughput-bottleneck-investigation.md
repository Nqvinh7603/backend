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

Low CPU with flat throughput means requests are **waiting**, not computing. Rule out the **load generator** first, then use **Little's law** to find the **queue that is growing**.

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

## 1. What does Little's law say?

Like a checkout counter: people in line = arrivals per minute × time per person.

- 800 req/s × 0.05 s = **40 requests at once**.
- The DB pool has exactly 40 connections: new requests **queue up**, and the CPU stays idle.

## 2. Where do you look for the queue?

- **Load generator**: a k6/Gatling machine out of CPU or bandwidth gives wrong numbers.
- **Pools**: `hikaricp.connections.pending` > 0 means waiting for DB connections.
- **Locks**: a few thread dumps seconds apart; many threads `BLOCKED` in one place is a clue.
- **Kubernetes**: CPU throttled by the limit even at 40% average.

## 3. How do you fix it?

- Grow the pool **only if downstream has room** (the DB can take more).
- Better: **hold resources for less time**, such as faster queries and no HTTP calls inside transactions.
- **Change one thing at a time**, then measure.

## Follow-up questions

- **Do virtual threads fix it?** They remove the thread limit, but the bottleneck moves to the DB pool.
- **How do you spot CPU throttling?** The metric `container_cpu_cfs_throttled_periods_total` rises.
- **Trap:** "Spare CPU means more instances will be faster." If the bottleneck is the DB or a shared lock, the queue only grows.
