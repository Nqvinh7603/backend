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

Micrometer measures, Actuator exposes `/actuator/prometheus`, Prometheus pulls it, Grafana draws it. An SLI measures user experience, an SLO is the target (99.9% over 30 days). Alert on the SLO, not on CPU.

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

## 1. Metrics from Spring Boot to Grafana

Each time `GET /orders` finishes, Micrometer adds 1 to `http_server_requests_seconds_count` with a `status` label, and adds the elapsed time to `_sum`. Every 15–30 seconds Prometheus comes to read the numbers, and Grafana queries them to draw. The app needs `micrometer-registry-prometheus` and an open endpoint:

```properties
management.endpoints.web.exposure.include=health,prometheus
# publish histogram buckets so Prometheus can compute p99
management.metrics.distribution.percentiles-histogram.http.server.requests=true
```

JVM heap, GC and the HikariCP pool come with metrics already, with nothing to write.

## 2. A 99.9% SLO allows 43 minutes of failure a month

Pick the SLI first, say the share of requests returning 2xx/4xx under 300 ms. The SLO sets a target for it: 99.9% over 30 days. The remaining 0.1% is the error budget, which is 43.2 minutes of total failure out of the 43,200 in the month. With plenty of budget left, keep releasing; when it's nearly gone, stop and work on stability.

## 3. Alerting on the error budget

If CPU hits 85% at 2 a.m. and customers are still ordering normally, leave it on the dashboard for the morning. Page someone only when the budget burns fast: the error rate over both 1 hour and 5 minutes is 14.4 times the allowed level, or 1.44%. One hour at that rate uses 2% of the month's budget. A slow burn over several days becomes a ticket.

A dead app records no 5xx at all, so also measure at the load balancer or probe from outside.

## Follow-up questions

- **Which labels must you avoid?** `userId`, raw URLs: the number of time series explodes (cardinality).
- **What if a batch job ends before Prometheus scrapes it?** Push via Pushgateway or OTLP.
- **Why does the error-rate alert fire every night?** Few requests at night, so one failure crosses the threshold. Use longer windows and a minimum request count.
- **Trap:** If you only watch average latency, you never see the slowest group of requests. Look at p95 and p99.
