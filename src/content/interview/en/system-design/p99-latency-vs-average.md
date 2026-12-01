---
title: "Why measure latency with p99 instead of the average?"
level: junior
access: free
order: 420
subtopic: scale-reliability
tags: [performance, latency, observability]
posts: [nguyen-tac-scalability-performance-availability, performance-test-load-stress-soak]
related: [slow-service-optimization-order, littles-law-capacity-estimation]
quiz:
  question: "Two instances report p99 of 100 ms and 300 ms and get different request volumes. How do you get the service-wide p99?"
  options:
    - "Average them: (100 + 300) / 2 = 200 ms"
    - "Take the larger one, 300 ms, as the worst case"
    - "Merge both instances' histograms, then compute the percentile"
    - "Add them up: 400 ms for the whole service"
  answer: 2
  why: "Percentiles cannot be added or averaged; merge the underlying distributions (histograms) and recompute. Averaging is the most common mistake and yields a number that matches no real request."
---

## Short answer

**The average hides the slow requests**: 99 requests at 10 ms and 1 at 5 s average ~60 ms, which looks fine. **p99** is the threshold 99% of requests beat: it reflects the experience of the **worst-served users**.

```mermaid
flowchart TD
  P["Page calls 100 services<br/>in parallel"] --> S["Each service<br/>1% slow calls"]
  S -->|"1 − 0.99¹⁰⁰"| R["≈ 63% of page loads<br/>hit at least 1 slow"]
  R --> T["Service p99 ≈ page p50"]
```

**3 points to say:**

1. Latency has a **long tail** (GC pauses, lock contention, retries); the average doesn't say **how many people** wait.
2. **Fan-out amplifies the tail**: each service's p99 becomes ~the page's p50, so large systems also watch **p99.9**.
3. Measure with **histograms**, never average percentiles across instances; an SLO always states **throughput** ("p99 < 300 ms at 1,000 RPS").

## 1. Why does latency have a long tail?

Latency distributions are usually **right-skewed** (long tail) because of:

- **GC pauses**, cache misses, lock contention.
- **Retries**, noisy neighbours (other workloads on the same host eating resources).

A few large values pull the average up, but it still doesn't say **how many people** are affected.

## 2. Why does p99 matter for microservices?

```text
a page calls 100 services in parallel, each with p99 = 1 s
P(at least 1 slow call) = 1 − 0.99¹⁰⁰ ≈ 63%
→ each service's p99 becomes ~the page's p50
```

That's why large systems care about **p99.9** too.

## 3. How do you measure correctly?

- Use **histograms** (Micrometer + Prometheus `histogram_quantile`).
- **Don't average percentiles** across instances: percentiles don't aggregate.
- Measure on the client **including queueing time** (avoid coordinated omission: the load tool ignoring time a request should already have been sent).
- SLO shape: "p99 < 300 ms at 1,000 RPS, over a 5-minute window".

## 4. How do you cut tail latency?

- Sensible **timeouts**.
- **Hedged requests**: send a second copy after the p95 threshold.
- Avoid long GC pauses (G1/ZGC).
- **Bounded queues**, and separate slow workloads from fast ones.

## Follow-up questions

- **Measure percentiles on the client or server?** Both; the client reflects the real experience.
- **Is p99 at 10 RPS the same as at 10K RPS?** No, different stories; always state throughput.
- **Trap:** "Average the p99s of 10 pods to get system p99." Merge the histograms first, then compute the percentile.

::::deep[How hedged requests work, and their cost]
Send the request to one replica; if there's no answer by the p95 time, send a second copy to another replica, take whichever answers first, and cancel the other. Only ~5% of requests are duplicated, so load rises a little, but the tail drops sharply. Use it only for **reads or idempotent** operations; for non-idempotent writes, sending twice corrupts data.
::::
