---
status: hidden
title: "How do you monitor Spring Boot with Prometheus and Grafana? What are SLIs and SLOs, and what should you alert on?"
level: mid
access: pro
order: 850
subtopic: sre
tags: [observability, prometheus, grafana, micrometer, slo]
posts: [spring-boot-actuator-va-giam-sat-production, logging-tap-trung-elk-va-structured-log]
related: [logs-metrics-traces-incident-debug, kubernetes-hpa-autoscaling-spring-boot, aws-cloudwatch-logs-metrics-alarms]
quiz:
  question: "A team alerts on CPU > 80%. They get paged every night although customers see no errors. What should change?"
  options:
    - "Raise the threshold to 95% to get fewer alerts"
    - "Mute alerts at night and check the dashboard in the morning"
    - "Add RAM and disk alerts to complete the set"
    - "Alert on the SLO: error rate and latency users actually see"
  answer: 3
  why: "Alerts should follow symptoms users feel (errors, slowness) against the SLO. High CPU with no customer impact belongs on a dashboard, not in a page."
  wrong:
    - "Still a resource alert: 95% CPU can be harmless, while customer errors at low CPU page nobody."
    - "A real incident at night would go unseen until morning; a noisy alert should be fixed, not muted."
    - "More resource alerts add the same kind of noise and still do not say whether customers are affected."
---

## Short answer

**Micrometer** measures, **Actuator** exposes `/actuator/prometheus`, **Prometheus** pulls it, **Grafana** draws it. An **SLI** measures user experience, an **SLO** is the target (99.9% over 30 days). Alert on the **SLO**, not on CPU.

```mermaid
flowchart TD
  A["Spring Boot<br/>Micrometer"] -->|"/actuator/prometheus"| P["Prometheus<br/>scrape 15–30s"]
  P --> G["Grafana dashboard"]
  P --> AM["Alertmanager<br/>on SLO"]
```

**3 points to say:**

1. Prometheus pulls; the app doesn't push.
2. A 99.9% SLO allows 0.1% errors.
3. Alert on symptoms, not causes.

## 1. How do you enable metrics in Spring Boot?

Add `micrometer-registry-prometheus`, then expose the endpoint:

```properties
management.endpoints.web.exposure.include=health,prometheus
# publish histogram buckets so Prometheus can compute p99
management.metrics.distribution.percentiles-histogram.http.server.requests=true
```

Built-in metrics: `http_server_requests_seconds` (latency, status), JVM heap, GC, HikariCP pool.

## 2. What are SLI, SLO and error budget?

Like a delivery promise: "99.9% of orders arrive on time each month". The remaining 0.1% is the **error budget** (the failures you're allowed).

| | Example |
| --- | --- |
| SLI | share of requests returning 2xx/4xx under 300 ms |
| SLO | 99.9% over 30 days |
| Error budget | ~43 minutes of failure per month |

## 3. What do you alert on?

- **Page someone**: budget burning fast (high burn rate), e.g. the error rate over both 1 hour and 5 minutes is 14.4× the allowed level.
- **Open a ticket**: budget burning slowly over days.
- CPU, RAM, GC: dashboard only, for investigation.
- A dead app emits no 5xx series, so the error ratio looks fine: also measure at the load balancer or probe from outside.

## Follow-up questions

- **Which labels must you avoid?** `userId`, raw URLs: the number of time series explodes (cardinality).
- **Batch job ends before Prometheus scrapes it?** Push via Pushgateway or OTLP.
- **The error-rate alert fires every night?** Few requests at night, so one failure crosses the threshold: use burn rate over longer windows and a minimum request count.
- **Trap:** "Average latency is enough." Averages hide the slow tail; look at p95 and p99.
