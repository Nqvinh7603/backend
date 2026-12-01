---
title: "What is Little's Law and how do you use it to estimate capacity?"
level: mid
access: free
order: 320
subtopic: estimation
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
---

## Short answer

**Little's Law: L = λ × W**: requests in flight equal **throughput** times **average time in the system**; **1,000 QPS × 200 ms ≈ 200 requests** in flight. It holds for any stable system, with no assumption about distributions.

```mermaid
flowchart TD
  A["λ: 1,000 QPS"] --> X["L = λ × W"]
  B["W: 200 ms"] --> X
  X --> R["≈ 200 requests in flight"]
  R --> P["Size pool, instances, consumers"]
```

**3 points to say:**

1. Use it to size **connection pools, instance counts, consumers**, and backlog drain time (**W = L / λ**).
2. Target **60–70% utilization**, use **p99** when it matters, and add headroom for peaks and losing a node.
3. **When W grows, L grows**: a slow dependency drains the thread pool; **timeouts and bulkheads** keep L bounded.

## 1. How do you use the formula?

```text
L = λ × W
2000 req/s × 0.015 s = 30 concurrent DB connections
W = L / λ   → 50,000 queued messages ÷ 500/s = 100 seconds to drain
```

## 2. How does it apply in practice?

- **Connection pool**: 2,000 QPS, each request holding a connection for 15 ms → ~**30** connections. With a pool of 10, requests queue and latency spikes.
- **Instance count**: 5,000 QPS × 100 ms = 500 in flight; each instance is happy at 100 → **5 instances**, plus 30–50% headroom for peaks and losing a node.
- **Kafka consumers**: 10K messages/s × 20 ms → **200 parallel workers**; with sequential processing per partition you need ≥ 200 partitions or parallelism inside the consumer.

## 3. What are the law's limits?

- It uses **averages** in a steady state.
- Near 100% utilization, waiting time **grows non-linearly** → aim for pools at **60–70%**.
- For tail latency, compute with **p99** instead of the mean.

## 4. Why does a slow dependency drain the thread pool?

- QPS stays the same, but **W rises** → **L rises** with it.
- A dependency going from 50 ms to 2 s: busy threads multiply by 40.
- Cap it with **timeouts** and **bulkheads** to bound L.

## Follow-up questions

- **Do virtual threads change the maths?** Threads stop being the bottleneck, but **DB connections** still bound L.
- **What do you pair it with for safety?** Timeouts and bulkheads to bound L when W rises unexpectedly.
- **Trap:** "A bigger pool always helps." If the database is the bottleneck, raising L only raises W.

::::deep[Why near-100% utilization is bad]
In queueing theory (e.g. the M/M/1 model), waiting time is proportional to ρ/(1−ρ), where ρ is utilization. At 50% you wait 1× the service time, at 80% 4×, at 90% 9×, at 99% 99×. So a pool that's "just enough" by Little's Law breaks at peak; the 30–50% headroom keeps ρ in the safe zone.
::::
