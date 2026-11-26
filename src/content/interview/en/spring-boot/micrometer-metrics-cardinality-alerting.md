---
title: "How do Counter, Gauge and Timer differ in Micrometer? How would you set metrics and alerts for a payment API?"
level: mid
access: pro
order: 220
tags: [micrometer, metrics, alerting, observability]
posts: [spring-boot-actuator-va-giam-sat-production, xoa-du-lieu-cu-an-toan]
related: [spring-boot-actuator-endpoints-security, kubernetes-liveness-readiness-spring-boot, distributed-scheduled-jobs-quartz-shedlock]
---

## Short answer

A Counter only goes up (requests, errors), a Gauge is an instantaneous value that rises and falls (queue length, active connections), and a Timer records both count and duration with percentiles/histograms (latency). Typical misuse: a Gauge to count requests, or a Counter for something that can decrease. Tags must have low cardinality: tagging with `userId` or `orderId` creates millions of time series, bloating Prometheus memory and slowing queries. Alerts should be based on user-visible symptoms: error rate and latency against an SLO.

## Deep dive

```java
Timer.builder("payment.request")
     .tag("provider", "vnpay")             // a few values: OK
     .tag("outcome", "success")            // success/declined/error: OK
     .publishPercentileHistogram()
     .register(registry)
     .record(() -> gateway.charge(req));
```

Each combination of tag values is a separate time series. `provider` × `outcome` × `uri` giving a few hundred series is fine; adding `userId` explodes it. Per-user information belongs in logs and traces (with a `traceId`), not metrics. Note that the `uri` tag must be a template (`/orders/{id}`), which Spring already does; never tag with the raw URL.

Alerts for a payment API:

| Signal | Example threshold |
|---|---|
| 5xx/timeout rate | > 2% over 5 minutes |
| p99 latency | > 3s over 10 minutes |
| Payment success rate | 30% below the same hour last week |
| Orders stuck in `PENDING` | > 50 orders older than 15 minutes |
| SLO burn rate | Error budget burning 14× too fast |

A job that silently stops (dead cron, stuck lock) produces no errors, so you must alert on **absence**: the job writes a `last_success_timestamp` gauge and you alert when `time() - last_success > 2 × interval`, or use a dead man's switch (the job pings a heartbeat URL; no ping, alert).

## Tips & follow-ups

- Follow-up: client-side percentiles can't be aggregated across pods; use histograms and `histogram_quantile` in Prometheus.
- Scoring point: every alert must be actionable with a runbook; cause-based alerts (CPU 80%) are usually noisy.
- Use a `MeterFilter` to block high-cardinality tags coming from libraries.
- **Common misconception:** "average latency is enough". Averages hide the tail; users suffer at p99.
