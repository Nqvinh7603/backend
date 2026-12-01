---
title: "How do Counter, Gauge and Timer differ in Micrometer? How would you set metrics and alerts for a payment API?"
level: mid
access: pro
order: 540
subtopic: jobs-ops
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
---

## Short answer

**Counter** only goes up, **Gauge** is a current value that goes up and down, **Timer** records count and duration and gives percentiles. Tags must have **low cardinality**, and alerts fire on **user-visible symptoms** against the SLO.

```mermaid
flowchart TD
  Q["What to measure?"] -->|"counting events"| C["Counter"]
  Q -->|"value up and down"| G["Gauge"]
  Q -->|"duration, percentiles"| T["Timer"]
  C --> A["Alert: error rate"]
  T --> L["Alert: latency vs SLO"]
```

**3 points to say:**

1. **Counter** (requests, errors), **Gauge** (queue length), **Timer** (latency, with percentiles).
2. **Low-cardinality** tags: a `userId` tag creates millions of time series; per-user data goes to logs/traces.
3. Alert on **symptoms and SLOs**, not CPU; for background jobs, alert on the **absence of a success signal**.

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

## Follow-up questions

- **Can client-side percentiles be aggregated across pods?** No. Use histograms and `histogram_quantile` in Prometheus.
- **A library adds high-cardinality tags?** Block them with a `MeterFilter`.
- **What makes a good alert?** Actionable (you know what to do after reading it) with a runbook; cause-based alerts like CPU 80% are usually noise.
- **Trap:** "Average latency is enough." The average hides the slow requests; users hurt at p99.

::::deep[The `uri` tag and real URLs]
The `uri` tag must be a template (`/orders/{id}`), not the real URL (`/orders/123`). Spring MVC and WebFlux already tag the template in `http.server.requests`. The usual mistake is building your own metric with `request.getRequestURI()`, or an HTTP client calling a URL with the id already concatenated: every id becomes a new series.
::::
