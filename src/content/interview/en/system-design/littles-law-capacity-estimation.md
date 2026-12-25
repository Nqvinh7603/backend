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

**Little's Law: L = λ × W**: requests in flight equal **throughput** times **average processing time**. **500 QPS × 100 ms = 50 requests** at once.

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

## 1. How is the formula used?

Like a café: 30 customers an hour, each staying 2 hours, means about 60 people inside at any time.

```text
L = λ × W
500/s × 0.1 s = 50          // remember to convert ms to seconds
2,000/s × 0.015 s = 30 DB connections
```

## 2. Applying it in practice?

- **Connection pool**: 30 connections needed; a pool of 10 means queuing and latency spikes.
- **Instances**: 500 concurrent, each instance comfortable at 100 → **5 instances**, plus 30–50% headroom.
- **Backlog**: W = L / λ; 50,000 queued messages ÷ 500/s = 100 seconds.

## 3. Why does a slow dependency drain the thread pool?

QPS stays the same but **W rises**, so **L rises**: a dependency going from 50 ms to 2 s means 40× more busy threads. Cap it with **timeouts** and **bulkheads** (a separate pool per dependency).

## Follow-up questions

- **Why not run at 100%?** Near 100%, wait time grows non-linearly.
- **What do virtual threads change?** Threads stop being the bottleneck, but DB connections still cap L.
- **Trap:** "A bigger pool always helps." If the DB is the bottleneck, raising L just raises W.
