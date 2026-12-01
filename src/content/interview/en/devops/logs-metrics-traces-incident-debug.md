---
title: "How do logs, metrics and traces differ in role? An API is occasionally 5 seconds slow: which do you reach for first?"
level: senior
access: pro
order: 550
subtopic: observability
tags: [observability, tracing, metrics, logging]
posts: [logging-tap-trung-elk-va-structured-log]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, blue-green-vs-canary-deployment]
quiz:
  question: "An API is occasionally slow by exactly 5 seconds. In what order do you investigate?"
  options:
    - "Log → metric → trace: grep logs across the system first"
    - "Trace → log → metric: open a random trace first"
    - "Logs only, because logs already have every detail needed"
    - "Metric → trace → log, linked together by traceId"
  answer: 3
  why: "Metrics tell you whether there is a problem, how big, and since when; a trace shows which span takes 5 seconds; logs for that traceId give the detail. Grepping logs first drowns you in data without knowing what to look for."
---

## Short answer

**Metrics** answer "**is something wrong, how big, since when**" and drive alerts; **traces** answer "**where is it slow**"; **logs** answer "**what exactly happened**". Investigate in that order, linked by **traceId**.

```mermaid
flowchart TD
  M["Metric: p99 up since 10:05"] --> T["Trace a slow request:<br/>which span takes 5 s?"]
  T -->|"traceId"| L["Logs of that request"]
  L --> C["Cause: timeout, pool"]
```

**3 points to say:**

1. **Metrics** are cheap and drive alerts; **traces** localize the problem in the call chain; **logs** give details.
2. Order: **metric → trace → logs by traceId**; a round number like **5 seconds** is usually a **timeout** (connect, DNS, pool).
3. Link the three signals with **traceId** in logs, **exemplars** on metrics, and **OpenTelemetry** as the common collection standard.

## 1. What are the investigation steps?

1. **Metrics**: when did p99 rise; does it line up with a deploy, peak hours, GC pauses, pool waits (`hikaricp_connections_pending`), CPU throttling? **One pod or all of them?**
2. **Traces**: filter traces > 3 seconds (tail-based sampling keeps enough slow ones). Is the slow span the DB, the payment gateway, or **a gap with no span** (waiting on a thread pool, GC, a lock)?
3. **Logs**: by traceId, look at retries, timeouts, SQL, parameters.

## 2. What does a 5-second figure suggest?

Usually **a default timeout**, not genuinely slow processing:

- Connect timeout, DNS.
- A retry after a timeout.
- The pool's `connectionTimeout`.

## 3. How do the three signals differ?

| | Metrics | Traces | Logs |
|---|---|---|---|
| Question | How much, trends | Where in the call chain | Which details |
| Cost | Low (aggregated) | Medium (needs sampling) | High (per line) |
| Alerting | Primary | Rare | Limited |

## 4. How do you connect the three?

- **traceId** in logs and traces; **exemplars** (metric points carrying a sample traceId).
- **OpenTelemetry** as the common collection standard.
- Spring Boot 3 and 4: Micrometer for metrics and tracing, exported over OTLP; **Spring Boot 4** bundles it into `spring-boot-starter-opentelemetry`.

## Follow-up questions

- **What should you alert on?** SLOs (share of requests under 300 ms) and burn rate, not CPU thresholds.
- **Does 1% sampling lose rare slow traces?** With head-based, yes; tail-based keeps error/slow traces.
- **Trap:** "Centralised logs are enough observability." Without metrics and traces it's hard to know where to start.

::::deep[Reading percentiles correctly]
Averages hide outliers: always look at percentiles computed from **histograms**. Don't average per-pod p99s; merge histograms first (`histogram_quantile(0.99, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))`). Also check p99 per pod: a single slow pod usually means a bad node, a noisy neighbour, or that pod doing heavy GC.
::::
