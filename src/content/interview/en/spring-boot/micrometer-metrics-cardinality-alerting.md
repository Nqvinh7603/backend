---
title: "How do Counter, Gauge and Timer differ in Micrometer? How would you set metrics and alerts for a payment API?"
level: mid
access: pro_only
order: 540
subtopic: jobs-ops
tier: extended
tags: [micrometer, metrics, alerting, observability]
posts: [spring-boot-actuator-va-giam-sat-production, xoa-du-lieu-cu-an-toan]
related: [spring-boot-actuator-endpoints-security, kubernetes-readiness-liveness-probes, distributed-scheduled-jobs-quartz-shedlock]
quiz:
  question: "You add a `userId` tag to the `payment.latency` Timer to ease investigations. What is the main consequence?"
  options:
    - "Nothing: Prometheus merges tag values into one series"
    - "The Timer loses percentiles because the tag is not numeric"
    - "Each user creates a time series, and the series count explodes"
    - "Micrometer rejects tags with more than 100 values at startup"
  answer: 2
  why: "Every combination of tag values is its own time series, so `userId` creates millions of them. Per-user data belongs in logs/traces; tags should have few values, like status or endpoint."
  wrong:
    - "Prometheus merges nothing: every distinct combination of label values is its own stored, indexed series."
    - "Tags are always strings, and percentiles come from the recorded durations, so they stay. What changes is the series count."
    - "By default Micrometer puts no cap on tag values: it keeps accepting them, so the series pile up at runtime."
---

## Short answer

A **Counter** only goes up, a **Gauge** goes up and down, a **Timer** measures duration. Tags must have **few values**; alert on **symptoms users can see**.

```mermaid
flowchart TD
  Q["What to measure?"] -->|"counting events"| C["Counter"]
  Q -->|"value up and down"| G["Gauge"]
  Q -->|"duration, percentiles"| T["Timer"]
  C --> A["Alert: error rate"]
  T --> L["Alert: latency vs SLO"]
```


**3 points to say:**

1. Counter counts, Gauge samples, Timer times.
2. Never tag with `userId`.
3. Alert on symptoms, not CPU.

## 1. How do the three metric types differ?

Like a car dashboard: the odometer (Counter, only goes up), the fuel gauge (Gauge, up and down), the lap stopwatch (Timer).

| Type | Value | Example |
|---|---|---|
| Counter | Only increases | Requests, errors |
| Gauge | Up and down | Queue length |
| Timer | Count + duration | Payment gateway latency |

## 2. Why is a `userId` tag dangerous?

Each combination of tag values is **its own series** (time series). `provider` × `outcome` gives a few dozen series, fine; adding `userId` gives **millions**, and Prometheus runs out of memory. Per-user data belongs in **logs and traces**.

## 3. What alerts for a payment API?

- **Error rate** > 2% over 5 minutes.
- **p99 latency** > 3 seconds over 10 minutes.
- **Payment success rate** drops sharply versus the same hour last week.
- **Silent job death**: alert when there has been no successful run for too long.

## Follow-up questions

- **Can per-pod percentiles be combined?** No; publish histograms and compute in Prometheus.
- **A library adds a high-cardinality tag?** Block it with a `MeterFilter`.
- **Trap:** "Average latency is enough." Averages hide the slow requests; users suffer at p99.
