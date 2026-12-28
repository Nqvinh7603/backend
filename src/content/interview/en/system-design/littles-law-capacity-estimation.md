---
title: "What is Little's Law and how do you use it to estimate capacity?"
level: mid
access: pro
order: 320
subtopic: estimation
tier: extended
tags: [estimation, capacity, performance]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, slow-service-optimization-order]
quiz:
  question: "A service handles 500 QPS and each request takes 100 ms on average. By Little's Law, about how many requests are in flight at once?"
  options:
    - "5"
    - "50"
    - "500"
    - "5,000"
  answer: 1
  why: "L = λ × W = 500/s × 0.1 s = 50. The usual slip is 500 from forgetting to convert 100 ms to seconds; this number sizes thread and connection pools."
  wrong:
    - "5 would be right only if each request took 10 ms: 500 × 0.01 s."
    - "500 comes from multiplying by 1 second, forgetting that 100 ms is 0.1 s."
    - "5,000 would mean each request takes 10 seconds. At 0.1 s it is only 50."
---

## Short answer

Little's Law: L = λ × W. The number of requests in flight equals throughput times average processing time. 500 QPS × 100 ms is 50 requests at once.

```mermaid
flowchart TD
  A["λ: 1,000 QPS"] --> X["L = λ × W"]
  B["W: 200 ms"] --> X
  X --> R["≈ 200 requests in flight"]
  R --> P["Size pool, instances, consumers"]
```

**3 points to say:**

1. Size pools, instances, consumers.
2. Aim for 60–70% utilization.
3. When W rises, L rises.

## 1. Turn QPS and latency into requests in flight

The dashboard shows 500 requests per second and an average latency of 100 ms. Those two numbers are enough to know that about 50 requests are running in the service at any moment:

```text
L = λ × W
500/s × 0.1 s = 50          // remember to convert ms to seconds
2,000/s × 0.015 s = 30 DB connections
```

The last line applies the same formula to the DB: 2,000 queries per second, each holding a connection for 15 ms.

## 2. Size connection pools, instances and queue delay

If you need 30 connections and the pool has 10, it can run at most 10 / 0.015 ≈ 667 queries per second. The rest queue up and latency keeps climbing.

For instances, say there are 500 concurrent requests and a load test shows each instance is comfortable at 100. You need 5, plus 30–50% headroom, which makes 7 or 8.

Turn the formula around to W = L / λ and it gives queue delay. With 50,000 messages waiting and consumers handling 500 per second, a message that arrives now waits about 100 seconds.

## 3. A dependency slowing to 2 seconds drains the thread pool

At a steady 100 QPS, a dependency that answers in 50 ms keeps 5 threads busy. If it slows to 2 seconds you need 200, which is 40 times as many and exactly Tomcat's default maximum. From then on, even APIs that never call that dependency wait for a thread.

Set timeouts to cap W, and use bulkheads (a separate pool per dependency) so one slow call can't take every thread.

## Follow-up questions

- **Why not run at 100%?** Close to 100%, waiting time climbs very fast, and even a small burst builds a long queue.
- **What do virtual threads change?** Threads stop being the limit, but DB connections still cap L.
- **Trap:** Enlarge the connection pool while the DB itself is overloaded and the queries compete for CPU and slow down. L goes up, W goes up with it, and throughput stays flat.
