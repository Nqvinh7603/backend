---
title: "What are the golden signals, RED and USE? What goes on a service's first dashboard?"
level: junior
access: pro
order: 810
subtopic: sre
tags: [observability, monitoring, grafana, sre]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-grafana-slo-alerting, prometheus-pull-model-cardinality, logs-metrics-traces-incident-debug]
quiz:
  question: "You build a REST API dashboard with the RED method. What are the three charts?"
  options:
    - "Requests per second, error rate, response time p95/p99"
    - "CPU, RAM, disk"
    - "Pod count, node count, namespace count"
    - "Commits, deploys, bugs"
  answer: 0
  why: "RED is Rate, Errors, Duration, seen from the caller's side. CPU, RAM and disk belong to USE, which is for resources such as machines, databases and queues."
  wrong:
    - "Those are resource metrics, which belong to USE. They do not tell whether API callers are served well."
    - "Those count infrastructure and say nothing about the service's requests."
    - "Those measure the delivery process, not the health of the API while it runs."
---

## Short answer

**RED** is for **services**: Rate, Errors, Duration. **USE** is for **resources** (CPU, disk, pools): Utilization, Saturation, Errors. Google's **4 golden signals** (latency, traffic, errors, saturation) combine both.

| Method | Covers | Example |
|---|---|---|
| RED | Rate, Errors, Duration | req/s, % 5xx, p99 |
| USE | Utilization, Saturation, Errors | CPU 80%, queue length, disk errors |
| Golden signals | latency, traffic, errors, saturation | overall service health |

**3 points to say:**

1. RED is the user's view.
2. USE finds resource bottlenecks.
3. Use percentiles, not averages.

## 1. What's on the first dashboard?

Like driving: RED is whether the car runs smoothly; USE is the temperature, fuel and tyre-pressure gauges.

- Top row: the API's RED (req/s, % 5xx, p95, p99).
- Bottom row: USE of what the API depends on: pod CPU and RAM, connection pool, consumer lag.
- Add deploy markers to see which release made errors rise.

## 2. Why not averages?

An average of 120 ms can hide 1% of requests taking 5 seconds. p99 shows what your slowest users actually feel.

Failed requests are often fast and pull p99 down during an outage: chart latency of successful requests separately.

## Follow-up questions

- **How do you measure saturation?** Queue length, a full thread pool, requests waiting for a connection.
- **What do you alert on?** Symptoms users feel, not high CPU; see [Prometheus, Grafana and SLOs](https://steelreed.com/en/interview/devops/prometheus-grafana-slo-alerting/).
- **Error rate 0% but nobody can log in?** The load balancer fails requests before the app; no requests, no errors: alert when rate drops too.
- **Trap:** a 60-chart dashboard: during an incident nobody knows where to look. A few RED and USE charts read in 10 seconds.
