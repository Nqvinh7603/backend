---
title: "How do Counter, Gauge and Timer differ in Micrometer? How would you set metrics and alerts for a payment API?"
level: mid
access: pro
order: 540
subtopic: jobs-ops
tags: [micrometer, metrics, alerting, observability]
posts: [spring-boot-actuator-va-giam-sat-production, xoa-du-lieu-cu-an-toan]
related: [spring-boot-actuator-endpoints-security, kubernetes-readiness-liveness-probes, distributed-scheduled-jobs-quartz-shedlock]
---

## Short answer

A **Counter** only goes up (requests, errors), a **Gauge** is an instantaneous value that goes up and down (queue length), and a **Timer** records both count and duration and gives percentiles (latency). Tags must have **low cardinality** (few distinct values): tagging `userId` creates millions of time series. Alert on **symptoms users feel**: error rate and latency against the SLO.

## 1. How do the three meter types differ?

| Type | Value | Example |
|---|---|---|
| Counter | Only increases | Requests, errors |
| Gauge | Goes up and down, read on demand | Queue length, connections in use |
| Timer | Count + total time + histogram | Payment gateway call latency |

Common misuse: a Gauge to count requests, or a Counter for a value that can drop.

## 2. Why is a `userId` tag dangerous?

Every combination of tag values is **its own time series**. `provider` × `outcome` × `uri` at a few hundred series is fine; add `userId` and it explodes, and Prometheus bloats and slows down.

```java
Timer.builder("payment.request")
     .tag("provider", "vnpay")     // a few values: OK
     .tag("outcome", "success")    // success/declined/error: OK
     .publishPercentileHistogram()
     .register(registry)
     .record(() -> gateway.charge(req));
```

Per-user detail belongs in **logs and traces** (with a `traceId`), not in metrics.

## 3. What alerts would you set for a payment API?

| Signal | Example threshold |
|---|---|
| 5xx/timeout error rate | > 2% over 5 minutes |
| p99 latency | > 3s over 10 minutes |
| Payment success rate | Down 30% vs the same hour last week |
| Orders stuck in `PENDING` | > 50 orders older than 15 minutes |
| SLO burn rate | Burning error budget ~14x too fast |

## 4. How do you catch a job that dies silently?

It produces no errors, so alert on **absence**:

- The job writes a `last_success_timestamp` gauge; alert when `time() - last_success > 2 × period`.
- Or a **dead man's switch**: the job pings a heartbeat URL; no ping, alert.

## Summary

- Counter goes up, Gauge is instantaneous, Timer measures time and percentiles.
- Few tag values; per-user data goes to logs/traces.
- Alert on symptoms and SLOs, not CPU.
- Background jobs: alert when the success signal goes missing.

## Follow-up questions

- **Can client-side percentiles be aggregated across pods?** No. Use histograms and `histogram_quantile` in Prometheus.
- **A library adds high-cardinality tags?** Block them with a `MeterFilter`.
- **What makes a good alert?** Actionable (you know what to do after reading it) with a runbook; cause-based alerts like CPU 80% are usually noise.
- **Trap:** "Average latency is enough." The average hides the slow requests; users hurt at p99.

::::deep[The `uri` tag and real URLs]
The `uri` tag must be a template (`/orders/{id}`), not the real URL (`/orders/123`). Spring MVC and WebFlux already tag the template in `http.server.requests`. The usual mistake is building your own metric with `request.getRequestURI()`, or an HTTP client calling a URL with the id already concatenated: every id becomes a new series.
::::
