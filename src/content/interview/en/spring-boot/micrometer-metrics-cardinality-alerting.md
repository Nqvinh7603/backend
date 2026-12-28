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
    - "Each user creates a time series, and the metrics system slows down"
    - "Micrometer rejects tags with more than 100 values at startup"
  answer: 2
  why: "Every combination of tag values is its own time series, so `userId` creates millions of them. Per-user data belongs in logs/traces; tags should have few values, like status or endpoint."
  wrong:
    - "Prometheus merges nothing: every distinct combination of label values is its own stored, indexed series."
    - "Tags are always strings, and percentiles come from the recorded durations, so they stay. What changes is the series count."
    - "By default Micrometer puts no cap on tag values: it keeps accepting them, so the series pile up at runtime."
---

## Short answer

A Counter only goes up, a Gauge goes up and down, and a Timer records count and duration. Keep the number of tag values small. For a payment API, alert on what users run into: many errors, long waits.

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

## 1. Counter, Gauge and Timer during one payment

The payment gateway answers after 800 ms with an error. The `payment.latency` Timer records one more call of 800 ms, and the error Counter goes up by 1. Meanwhile a Gauge shows how many jobs are waiting in the reconciliation queue, a number that drops as jobs finish.

Use a Counter for rates and totals, and a Gauge for the value right now. A Timer already includes the number of calls, so you don't need a separate Counter just to count requests.

## 2. A `userId` tag blows up the number of time series

Prometheus stores each combination of tag values as its own time series. With 5 `provider` values and 4 `outcome` values you have 20 combinations. Add the `userId` of 100,000 users and that can reach 2 million, and Prometheus spends memory on every series.

To investigate one particular user, put the `userId` in logs and traces.

## 3. Four alerts for a payment API

These thresholds are a starting point; adjust them to your SLO:

- Error rate above 2% over 5 minutes.
- p99 latency above 3 seconds over 10 minutes.
- Payment success rate well below the same hour last week.
- The reconciliation job has gone too long without a successful run.

High CPU while payments are still fast doesn't need an alert; watching it on a dashboard is enough.

## Follow-up questions

- **Can per-pod percentiles be combined?** No; publish histograms and compute the percentile in Prometheus.
- **A library adds a tag with many values?** Drop the tag or deny the metric with a `MeterFilter`.
- **Trap:** Watching only average latency misses the slow requests. 98 requests at 100 ms and 2 at 10 seconds average 298 ms, while p99 is 10 seconds.
