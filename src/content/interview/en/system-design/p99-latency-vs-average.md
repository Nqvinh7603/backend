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

The average hides slow requests: 98 requests at 10 ms and 2 at 5 seconds average about 110 ms. p99 is the level that 99% of requests stay within, which here is 5 seconds.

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

## 1. Average latency says 110 ms while some users wait 5 seconds

The dashboard reads 110 ms, yet users complain about a page that spins for 5 seconds. In the example above no request took 110 ms at all: 98 finished in 10 ms and 2 took 5 seconds. That slow group is called the long tail, and it usually comes from GC pauses, cache misses, lock waits or retries.

## 2. Calling 100 services in parallel amplifies p99

```text
a page calls 100 services in parallel, each with p99 = 1 s
P(at least 1 slow call) = 1 − 0.99¹⁰⁰ ≈ 63%
```

The page has to wait for its slowest call. Each service is slow only 1% of the time, but about 63% of page loads hit at least one slow call. So a service's p99 ends up close to the median of the whole page.

## 3. Merging histograms to get p99 across instances

Instance A reports a p99 of 100 ms and instance B reports 300 ms. The 200 ms average means nothing, because A may be taking ten times as many requests as B. Have each instance export a histogram through Micrometer, then sum the buckets in Prometheus before calling `histogram_quantile`.

State the load along with the target, for example p99 under 300 ms at 1,000 RPS.

## Follow-up questions

- **Measure on the client or the server?** Both. Client numbers include network time, so they are closer to what users feel.
- **How do you reduce tail latency?** Set sensible timeouts, bound the queues, and separate slow work from fast work.
- **Trap:** Average the p99s of 10 pods and one very slow pod disappears behind the other nine, so the alert never fires.
