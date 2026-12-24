---
title: "PromQL: how do `rate` and `irate` differ? How do you get p99 latency from a histogram?"
level: mid
access: pro
order: 840
subtopic: sre
tags: [prometheus, promql, observability, latency]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-pull-model-cardinality, prometheus-grafana-slo-alerting, alertmanager-routing-grouping-inhibition]
quiz:
  question: "You want a chart of requests per second for the whole service from the counter `http_server_requests_seconds_count`. Correct query?"
  options:
    - "`http_server_requests_seconds_count`"
    - "`sum(rate(http_server_requests_seconds_count[5m]))`"
    - "`avg(http_server_requests_seconds_count[5m])`"
    - "`max(http_server_requests_seconds_count)`"
  answer: 1
  why: "A counter only goes up; its raw value means little. `rate()` gives the per-second increase over the window and handles resets when the app restarts; `sum` adds up the pods."
  wrong:
    - "The raw value is the total number of requests since the app started. It only climbs; it is not requests per second."
    - "`avg` does not accept a range vector, so the query errors. An average of a counter is not a rate anyway."
    - "`max` returns the largest counter among the pods, still a running total and not a rate."
---

## Short answer

A **counter** only goes up, so wrap it in **`rate()`**. **`rate`** averages over the whole window and suits **alerts**. **`irate`** uses only the last 2 points and reacts faster. p99 comes from **`histogram_quantile`** over buckets.

| Function | Use for |
|---|---|
| `rate(x[5m])` | req/s, errors/s, alerts |
| `irate(x[5m])` | charts that show short spikes |
| `increase(x[1h])` | total over 1 hour |
| `histogram_quantile(0.99, ...)` | p99 latency |

**3 points to say:**

1. Counters always go with `rate`.
2. Alert on `rate`, not `irate`.
3. p99 comes from buckets, with `sum by (le)`.

## 1. Everyday queries

`rate` is your average speed over the trip; `irate` is the speedometer right now.

```promql
# 5xx error ratio
sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))
/ sum(rate(http_server_requests_seconds_count[5m]))

# p99 latency
histogram_quantile(0.99,
  sum by (le) (rate(http_server_requests_seconds_bucket[5m])))
```

Spring Boot must publish the histogram: `management.metrics.distribution.percentiles-histogram.http.server.requests=true`.

## 2. Common mistakes

- `rate(sum(...))`: wrong order, loses reset handling; always write `sum(rate(...))`.
- A window that is too short: `rate` needs 2 samples inside it; use at least 4× `scrape_interval` so one failed scrape leaves no gap.
- No 5xx series yet: the error ratio is empty, not 0; add `or vector(0)` on dashboards.
- Averaging each pod's p99: percentiles can't be added or averaged; compute from merged buckets.

## Follow-up questions

- **How do you pick buckets?** Include one near your SLO (say 300 ms), or p99 is interpolated badly.
- **Summary or histogram?** A summary computes percentiles per pod and can't be merged; a histogram can.
- **p99 stuck at exactly 10 s during an incident?** The largest bucket is `le="10"` and slower requests fall into `+Inf`: add buckets beyond your timeout.
- **Trap:** alerting on `irate`: a 10-second spike wakes someone up at 3 a.m.
