---
title: "Why measure latency with p99 instead of the average?"
level: junior
access: free
order: 420
subtopic: scale-reliability
tags: [performance, latency, observability]
posts: [nguyen-tac-scalability-performance-availability, performance-test-load-stress-soak]
related: [slow-service-optimization-order, littles-law-capacity-estimation]
---

## Short answer

**The average hides the slow requests**: 99 requests at 10 ms and 1 at 5 s average ~60 ms, which looks fine, yet one person in a hundred waits 5 seconds. **p99** is the threshold 99% of requests beat: it reflects the experience of **the worst-off users**. SLOs are usually set on p95/p99 together with throughput.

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

## Summary

- Averages hide the slow tail; p99 shows the worst-off users.
- Fan-out amplifies the tail: a service's p99 becomes the page's p50.
- Measure with histograms; merge histograms before computing percentiles.
- Always state throughput alongside.

## Follow-up questions

- **Measure percentiles on the client or server?** Both; the client reflects the real experience.
- **Is p99 at 10 RPS the same as at 10K RPS?** No, different stories; always state throughput.
- **Trap:** "Average the p99s of 10 pods to get system p99." Merge the histograms first, then compute the percentile.

::::deep[How hedged requests work, and their cost]
Send the request to one replica; if there's no answer by the p95 time, send a second copy to another replica, take whichever answers first, and cancel the other. Only ~5% of requests are duplicated, so load rises a little, but the tail drops sharply. Use it only for **reads or idempotent** operations; for non-idempotent writes, sending twice corrupts data.
::::
