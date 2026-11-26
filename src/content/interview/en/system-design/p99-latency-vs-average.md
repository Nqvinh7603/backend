---
title: "Why measure latency with p99 instead of the average?"
level: junior
access: free
order: 90
tags: [performance, latency, observability]
posts: [nguyen-tac-scalability-performance-availability, performance-test-load-stress-soak]
related: [slow-service-optimization-order, littles-law-capacity-estimation]
---

## Short answer

The average hides the slow tail: 99 requests at 10 ms and one at 5 s average ~60 ms, which looks fine, yet one user in a hundred waits five seconds. p99 is the threshold that 99% of requests beat, reflecting the experience of your worst-served users. SLOs are usually set on p95/p99 together with throughput.

## Deep dive

Latency distributions are usually right-skewed (long tail) because of GC pauses, cache misses, lock contention, retries and noisy neighbours. The mean gets dragged by a few large values but still doesn't tell you how many users are affected.

Tail latency amplifies with fan-out: a page that calls 100 services in parallel, each with p99 = 1 s, has a 1 − 0.99¹⁰⁰ ≈ 63% chance that at least one call is slow. Each service's p99 becomes the page's p50. That is why large systems care about p99.9 too.

Measuring correctly:

- Use histograms (Micrometer + Prometheus `histogram_quantile`); never average percentiles across instances, because percentiles don't aggregate.
- Measure on the client side including queueing time, not only server processing time (coordinated omission).
- Phrase SLOs like "p99 < 300 ms at 1,000 RPS, over a 5-minute window".

Reducing the tail: sensible timeouts, hedged requests (send a second copy after p95), avoiding long GC pauses (G1/ZGC), bounded queues, separating slow workloads from fast ones.

## Tips & follow-ups

- Use the fan-out example to explain why p99 matters for microservices.
- Follow-up: "Client-side or server-side percentiles?" Both; the client side reflects real experience.
- Good signal: always pair it with throughput; p99 at 10 RPS and at 10K RPS are different stories.
- **Common misconception:** averaging the p99 of 10 pods gives the system p99. You must merge histograms and then compute the percentile.
