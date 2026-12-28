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

A counter only goes up, so wrap it in `rate()`. `rate` averages over the whole window and suits alerts; `irate` uses only the last 2 points and reacts faster. p99 comes from `histogram_quantile` over buckets.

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

## 1. How `rate` and `irate` read a counter

The counter reads 13,500, which is only the total number of requests since the app started. If it was 12,000 five minutes ago, `rate(x[5m])` gives 1,500 / 300 = 5 requests per second. A restart puts the counter back to 0, and `rate` notices and carries on.

`irate(x[5m])` ignores most of the window and takes the last two samples. The line shows short spikes, but it jumps around all the time.

## 2. Queries for 5xx error ratio and p99 latency

```promql
# 5xx error ratio
sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))
/ sum(rate(http_server_requests_seconds_count[5m]))

# p99 latency
histogram_quantile(0.99,
  sum by (le) (rate(http_server_requests_seconds_bucket[5m])))
```

The p99 query needs Spring Boot to publish buckets: `management.metrics.distribution.percentiles-histogram.http.server.requests=true`.

With several pods, add the buckets first and compute p99 after, as above. Taking each pod's p99 and averaging them gives a meaningless number.

## 3. Fixing empty or spiking PromQL charts

- The line has gaps: the window is too short. `rate` needs at least 2 samples, so use 4 times `scrape_interval` or more.
- The error ratio is empty: no 5xx series exists yet. Add `or vector(0)` to the numerator.
- It shoots up when a pod restarts: something takes the `rate` of a `sum` through a subquery. Turn it back into `sum(rate(...))`.

## Follow-up questions

- **How do you pick buckets?** Include one near your SLO (say 300 ms), or p99 is interpolated badly.
- **Summary or histogram?** Histogram, because it merges across pods. A summary computes its percentiles inside each pod.
- **Why is p99 stuck at 10 s during an incident?** The largest bucket is `le="10"` and slower requests fall into `+Inf`. Add buckets beyond your timeout.
- **Trap:** Put an alert on `irate` and a spike of a few seconds wakes someone up at 3 a.m.
