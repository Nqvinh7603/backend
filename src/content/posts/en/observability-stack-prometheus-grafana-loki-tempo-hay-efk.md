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

The p99 of `/checkout` shoots up at 9 p.m., and the alert fires just as it was set up to. The dashboard shows exactly when latency started climbing. But to find out which request is slow, and where, the person on call has to SSH into each server and grep each log file. It takes an hour.

This team has metrics, so they know something is wrong and since when. They lack centralized logs and traces. Logs tell you what happened inside one particular request. Traces show which services that request went through and where it waited. Each kind needs its own storage, and they are best added one at a time.

## Metrics and alerts with Prometheus and Alertmanager

Build metrics and alerts first; the choice here is fairly clear. Prometheus collects numbers at intervals from your app's `/actuator/prometheus`, Grafana draws them, Alertmanager groups alerts and sends them to whoever is on call.

Two things are worth getting right on day one. Don't use `user_id` or full URLs as labels, because each distinct value creates its own series and Prometheus uses up RAM very quickly. And alert on what customers feel, such as the 5xx rate and p99, with a `runbook_url` so the person you wake up knows what to open first. As alerts multiply you will need [Alertmanager's routing, grouping and inhibition](https://steelreed.com/en/interview/devops/alertmanager-routing-grouping-inhibition/).

Metrics with working alerts are already better than having metrics, logs and traces when nobody gets alerted.

## Choosing Loki or EFK for log storage

Logs take up most of the storage and the cost. The two usual options are Loki and EFK, which stands for Elasticsearch, Fluent Bit and Kibana.

Loki indexes only a few labels such as `app`, `namespace` and `level`, compresses the log lines and puts them on S3 or similar storage. That makes it cheap, and a single binary is enough to run it. In return, looking for a rare word across 30 days of logs is slow, because it has to scan. Elasticsearch indexes the content too, so any search is fast and you can aggregate on any field. The price is SSDs, JVM heap, shards, policies for deleting old logs, upgrades, and a person who really knows how to run it.

Think back to the last time you opened the logs. If what you typed was "`order-api` errors in the last 15 minutes", choose Loki. If your daily work is "find every request with order `ORD-123` over three weeks, grouped by customer", or the security team needs to dig through logs for audits, EFK is worth its cost.

With Loki, use Grafana Alloy to collect the logs. Many older tutorials still install Promtail, which reached end of life in March 2026. To go deeper, see [labels in Loki](https://steelreed.com/en/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/) and [EFK on Kubernetes](https://steelreed.com/en/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/).

## Adding a traceId to logs and storing traces in Tempo

With the logs in one place, the next step doesn't need anything installed: make every log line carry the `traceId`. Micrometer Tracing or OpenTelemetry already puts it in the MDC, and you only have to print it in your JSON logs. From then on, one id gets you every line of one request. Keep the id in the log line itself and don't make it a Loki label.

Once requests cross several services and you keep asking which part is slow, add Tempo. It also keeps its data on object storage and has no full index, so holding many traces stays cheap.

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

The most useful part is the links between metrics, traces and logs in Grafana. An exemplar attaches a traceId to a point on the graph, so a click on the p99 spike opens the slow trace; Prometheus needs the flag `--enable-feature=exemplar-storage` to keep them. From the trace you click through to the logs of that exact request. Finding the slow request, which took an hour at the start of this post, now takes a few clicks. [Tempo and exemplars](https://steelreed.com/en/interview/devops/tempo-traces-exemplars-metrics-to-logs/) shows how to configure each link.

## Choosing monitoring tools by number of services

On one VPS or a small cluster with fewer than five services, Prometheus, Grafana, Alertmanager and Loki are enough, and traces can wait. Somewhere between five and thirty services on Kubernetes, add Tempo and an OpenTelemetry Collector, and keep logs for 14 to 30 days. When audit requirements arrive, move the logs that need deep search to EFK or OpenSearch and leave the metrics in Prometheus.

If nobody has time to run any of this, rent Grafana Cloud, Elastic Cloud or whatever your own cloud offers. They charge per GB of logs, so first measure how much your app writes in a day.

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
