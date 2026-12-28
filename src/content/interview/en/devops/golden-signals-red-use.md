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

RED is for services: Rate, Errors, Duration. USE is for resources such as CPU, disk and pools: Utilization, Saturation, Errors. Google's four golden signals are latency, traffic, errors and saturation, which is RED plus how full things are.

| Method | Covers | Example |
|---|---|---|
| RED | Rate, Errors, Duration | req/s, % 5xx, p99 |
| USE | Utilization, Saturation, Errors | CPU 80%, queue length, disk errors |
| Golden signals | latency, traffic, errors, saturation | overall service health |

**3 points to say:**

1. RED is the user's view.
2. USE finds resource bottlenecks.
3. Use percentiles, not averages.

## 1. A customer says checkout is slow

Look at the RED row first to see whether it really is slow, then go down to the USE row to find the bottleneck. Say p99 is up and pod CPU is low, but the connection pool is full: requests are waiting for a connection, and more CPU won't help. So the first dashboard has:

- The top row is the API's RED: requests per second, percentage of 5xx, p95 and p99.
- The bottom row is USE for what the API depends on: pod CPU and RAM, connection pool, consumer lag.
- A vertical line at each deploy, to show which release the errors started with.

## 2. A 120 ms average hides two 5-second requests

Take 100 requests: 98 take 20 ms and 2 take 5 seconds. The average comes out around 120 ms, which looks fine. p99 comes out at 5 seconds, which is what your slowest users are living with.

p99 can mislead you too. Failed requests often return very fast, so in the middle of an outage p99 may drop as if the system had recovered. Chart the latency of successful requests separately to avoid that.

## Follow-up questions

- **How do you measure saturation?** Measure the work that has to wait: queue length, requests waiting for a connection, a full thread pool.
- **What do you alert on?** Symptoms users feel, not high CPU; see [Prometheus, Grafana and SLOs](https://steelreed.com/en/interview/devops/prometheus-grafana-slo-alerting/).
- **Error rate is 0% but nobody can get in?** Requests are stopped at the load balancer, so the app records no errors. Alert when the rate drops too.
- **Trap:** Packing 60 charts into one dashboard. During an incident nobody knows where to look.
