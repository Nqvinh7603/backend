---
title: "Choosing a monitoring stack for a small team: Prometheus, Grafana, Loki, Tempo or EFK"
description: "You got the alert, but it took an hour to find the slow request. What was missing? This post follows the order to build things in: metrics and alerts with Prometheus, logs with Loki or EFK, then Tempo for traces, and how to tell when it's time for the next piece."
date: 2026-12-16
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "si:grafana"
tags: [observability, prometheus, grafana, loki, tempo, efk, elasticsearch]
---

:::summary
For metrics and alerts, take Prometheus, Grafana and Alertmanager; there is little to think about. Logs are where you have to choose: Loki is cheap and light, EFK searches text better but needs someone to look after it. Traces come last, and all three only pay off once the traceId links them.
:::

The p99 of `/checkout` shoots up at 9 p.m., and the alert fires as it should. But to find out which request is slow, and where, the person on call has to SSH into each server and grep each log file, which takes an hour. This team has metrics, so they know when it started. They lack centralized logs, which show what happened inside one request, and traces, which show which service it waited in.

## Metrics and alerts with Prometheus and Alertmanager

**Build metrics and alerts first. These two alone are better than having all three signals when nobody gets alerted.**

| Tool | Job |
| --- | --- |
| Prometheus | Collects numbers at intervals from `/actuator/prometheus` |
| Grafana | Draws the graphs |
| Alertmanager | Groups alerts and sends them to whoever is on call |

- Don't use `user_id` or full URLs as labels. Each value creates its own series, and RAM fills very quickly.
- Alert on what customers feel, such as the 5xx rate and p99, with a `runbook_url` that says what to do first.
- As alerts multiply you will need [routing, grouping and inhibition](https://steelreed.com/en/interview/devops/alertmanager-routing-grouping-inhibition/).

## Choosing Loki or EFK for log storage

**Loki is cheap and light because it indexes only a few labels. EFK searches text faster but needs someone who can run it.**

EFK is Elasticsearch, Fluent Bit and Kibana. Logs take up most of the storage and cost, so choose by what you usually search for.

| | Loki | EFK |
| --- | --- | --- |
| Indexes | A few labels such as `app`, `level` | The content too |
| Stored on | S3 or similar, compressed | SSDs |
| A rare word across 30 days | Slow, it has to scan | Fast |
| Operation | One binary | JVM heap, shards, deleting old logs, upgrades |
| Suits | "`order-api` errors in the last 15 minutes" | "Every request with `ORD-123` over three weeks, by customer", audits |

Collect logs for Loki with Grafana Alloy, because Promtail reached end of life in March 2026. Read more: [labels in Loki](https://steelreed.com/en/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/), [EFK on Kubernetes](https://steelreed.com/en/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/).

## Adding a traceId to logs and storing traces in Tempo

**When every log line carries a `traceId`, one point on a graph leads you to the trace and then the logs of that exact request.**

```mermaid
flowchart LR
  A["App: metrics, JSON logs,<br/>OpenTelemetry traces"] --> P["Prometheus<br/>metrics"]
  A --> L["Loki or EFK<br/>logs"]
  A --> T["Tempo<br/>traces"]
  P --> G["Grafana: one screen,<br/>jump around by traceId"]
  L --> G
  T --> G
  P --> AM["Alertmanager<br/>pages on-call"]
```

1. Print the `traceId` in your JSON logs. Micrometer Tracing or OpenTelemetry already puts it in the MDC. Keep it in the log line, not as a Loki label.
2. When requests cross several services and you keep asking which is slow, add Tempo. It uses object storage and has no full index, so it stays cheap.
3. Turn on exemplars, which attach a traceId to a point on the graph. Prometheus needs the flag `--enable-feature=exemplar-storage`.

With these links, the hour at the start of this post becomes a few clicks. [Tempo and exemplars](https://steelreed.com/en/interview/devops/tempo-traces-exemplars-metrics-to-logs/) shows the configuration.

## Choosing monitoring tools by number of services

**With fewer than five services, traces can wait. Add tools when the number of services or an audit calls for them.**

| Size | What to run |
| --- | --- |
| One VPS or a small cluster, fewer than five services | Prometheus, Grafana, Alertmanager, Loki |
| Around five to thirty services on Kubernetes | Add Tempo and an OpenTelemetry Collector, keep logs 14 to 30 days |
| Audit requirements | Move logs that need deep search to EFK or OpenSearch |
| Nobody to run it | Rent Grafana Cloud, Elastic Cloud or your own cloud's service |

Rented services charge per GB of logs, so first measure how much your app writes in a day.

## Exercises

### Exercise 1: Loki or EFK for a team of 4

A team of 4 runs 8 Spring Boot services on a small Kubernetes cluster, with about 20GB of logs a day. They mostly open the logs of one service when something breaks. Loki or EFK, and how long do you keep the logs?

::::deep[Solution to Exercise 1]
Loki, on object storage, for about 14 days. This team reads logs by service and time range, which is what Loki does well. At 20GB a day, EFK needs several Elasticsearch nodes with SSDs and someone to handle shards, old log deletion and upgrades, and there are only four people.

The labels are just `namespace`, `app` and `level`; the `traceId` stays in the JSON line. If audit requirements come later, send only that part of the logs to EFK.
::::

Interviewers often follow up with [collecting logs from hundreds of services](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/), the same problem at a larger size.

## Useful phrases for interviews

- "Metrics tell us something is wrong, traces tell us where, logs tell us why."
- "We picked Loki because we filter by service and time, and it runs on object storage."
- "High-cardinality values like user IDs stay in the log line, not in labels."
- "Exemplars take us from a latency spike straight to the slow trace."
- "We'd move logs to EFK only if we needed full-text search for audit or security."
