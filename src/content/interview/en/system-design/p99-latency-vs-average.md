---
title: "Why measure latency with p99 instead of the average?"
level: junior
access: pro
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
  wrong:
    - "Percentiles cannot be averaged, least of all when the instances take different request volumes."
    - "300 ms is only an upper bound. If the slow instance takes few requests, the overall p99 is much lower."
    - "Each request runs on one instance, so latencies do not add up. The overall p99 cannot exceed 300 ms."
---

## Short answer

**The average hides slow requests**: 99 requests at 10 ms and one at 5 s average ~60 ms. **p99** is the threshold 99% of requests beat, reflecting **the worst-off users**.

```mermaid
flowchart TD
  P["Page calls 100 services<br/>in parallel"] --> S["Each service<br/>1% slow calls"]
  S -->|"1 − 0.99¹⁰⁰"| R["≈ 63% of page loads<br/>hit at least 1 slow"]
  R --> T["Service p99 ≈ page p50"]
```


**3 points to say:**

1. Latency has a long tail.
2. Fan-out amplifies the tail.
3. Merge histograms; never average p99s.

## 1. Why does latency have a "long tail"?

Like your commute: most days 20 minutes, but a traffic-jam day takes 2 hours; the average doesn't tell that story.

Causes: **GC pauses**, cache misses, lock contention, retries. The average doesn't say **how many people** were slow.

## 2. Why does p99 matter for microservices?

```text
a page calls 100 services in parallel, each with p99 = 1 s
P(at least 1 slow call) = 1 − 0.99¹⁰⁰ ≈ 63%
```

Each service's p99 becomes roughly **the page's median**.

## 3. How do you measure it correctly?

- Use **histograms** (Micrometer + Prometheus `histogram_quantile`).
- Two instances' p99s **can't be averaged**: merge the histograms, then compute.
- SLOs always include load: "p99 < 300 ms at 1,000 RPS".

## Follow-up questions

- **Measure on client or server?** Both; the client reflects real experience.
- **Reducing tail latency?** Sensible timeouts, bounded queues, separating slow work from fast.
- **Trap:** "Averaging 10 pods' p99s gives the system p99." You must merge histograms.
