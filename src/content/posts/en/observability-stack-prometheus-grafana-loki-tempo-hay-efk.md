---
title: "A practical observability stack: Prometheus + Grafana + Loki + Tempo or EFK, how to choose"
description: "What a small or medium team should run for monitoring: metrics with Prometheus, Grafana and Alertmanager; logs with Loki or EFK (Elasticsearch, Fluent Bit, Kibana); traces with Tempo. A comparison table of cost, operating effort and search power, and the order to build it in."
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

- For **metrics**, nearly everyone picks **Prometheus + Grafana + Alertmanager**.
- **Logs** are where you choose: **Loki** is cheap and light, **EFK** searches full text well but is heavy.
- For **traces**, use **Tempo** if you're already on Grafana; link metrics, logs and traces by **traceId**.
- Small teams: build in the order metrics → alerts → logs → traces.

**Read on if:** you're about to set up monitoring for a few services, or a DevOps interview asks "why this stack".
:::

## 1. Three signals, three questions

Each signal answers a different question during an incident:

- **Metrics**: is something wrong, and since when? (error rate, p99, CPU)
- **Logs**: what happened in that request? (errors, parameters, stack traces)
- **Traces**: which service and which step made the request slow?

A good stack lets you **go from a metric to a trace to the logs in a few clicks**; it isn't the stack with the most tools.

## 2. Metrics: little debate

**Prometheus** scrapes `/actuator/prometheus`, **Grafana** draws dashboards, **Alertmanager** groups and sends alerts. It's close to the default on Kubernetes and on a VPS too.

Two things to get right from day one:

- Keep labels low-cardinality (no `user_id`, no full URLs), or Prometheus eats RAM.
- Alert on symptoms users feel (5xx errors, p99, SLOs), with a `runbook_url`.

More: [Alertmanager routing, grouping, inhibition](https://steelreed.com/en/interview/devops/alertmanager-routing-grouping-inhibition/) · [silences and Karma](https://steelreed.com/en/interview/devops/alertmanager-silences-karma-alert-fatigue/).

## 3. Logs: Loki or EFK

This is the biggest decision, because logs take most of the storage and cost. (Promtail, Loki's old agent, reached end of life in March 2026; use Grafana Alloy.)

| Criterion | Loki + Grafana Alloy | EFK (Elasticsearch + Fluent Bit + Kibana) |
| --- | --- | --- |
| Indexing | labels only (app, namespace, level) | full text, every field |
| Storage | object storage (S3, MinIO), cheap | SSDs in the ES cluster |
| RAM, operating effort | low, runs as one binary | high: shards, JVM heap, ILM, upgrades |
| Rare word over 30 days | slow (scans) | fast |
| Analysis, aggregation | basic (LogQL to metrics) | strong (aggregations, Kibana Lens) |
| Fits | small teams already on Grafana, filtering by service and time | deep search, security, audit, logs as data for other teams |

A simple way to think about it: if your daily log reading is "`order-api` errors in the last 15 minutes", **Loki is enough**. If you need "every request with order `ORD-123` over 3 weeks, grouped by customer", **EFK** earns its cost.

Details: [Loki and label cardinality](https://steelreed.com/en/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/) · [EFK on Kubernetes](https://steelreed.com/en/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/).

## 4. Traces: Tempo

Tempo keeps data in object storage with no full index (lookup by **traceId**, TraceQL scans blocks), so keeping lots of traces stays cheap. The real value is in the **links**:

- **Exemplars**: from a p99 point on a dashboard, click into the slow trace.
- **Trace to logs**: from a trace, open that exact request's logs in Loki.
- **Derived fields**: from a log line with a `traceId`, open the trace.

The links only work if every log line carries the `traceId` (OpenTelemetry or Micrometer Tracing puts it in the MDC). See [Tempo and exemplars](https://steelreed.com/en/interview/devops/tempo-traces-exemplars-metrics-to-logs/).

## 5. Choosing by team size

| Situation | Suggestion |
| --- | --- |
| 1–5 services, one VPS or a small cluster | Prometheus + Grafana + Alertmanager + Loki; traces later |
| 5–30 services on Kubernetes | add Tempo and an OpenTelemetry Collector, keep logs 14–30 days |
| Audit, security, deep search requirements | metrics stay on Prometheus, logs move to EFK or OpenSearch |
| Don't want to run it yourself | Grafana Cloud, Elastic Cloud or your cloud's service; priced per GB of logs |

Build order for a small team: **metrics → alerts → logs → traces**. Good alerts without traces beat all three signals with nobody getting paged.

## 6. Scenario: an alert, but no root cause

A common situation for a team that has just set up monitoring:

- **Symptom:** the `/checkout` p99 alert fires at 9 p.m. The dashboard clearly shows latency rising, but it takes an hour of searching logs on each server to find the slow request.
- **Cause:** metrics exist, but logs are scattered and carry no `traceId`; with no traces, nobody knows which service is slow.
- **Fix:** ship logs to Loki with `app` and `namespace` labels; put the `traceId` in every log line; add Tempo and turn on exemplars. Next time: click the p99 point → slow trace → that request's logs.
- **What to say:** "Metrics say something is wrong, traces say where, logs say why. All three must link through the traceId."

## 7. Exercises

### Exercise 1: Pick a log store

A team of 4 runs 8 Spring Boot services on a small Kubernetes cluster, about 20GB of logs a day, and mostly reads logs per service when something breaks. Loki or EFK, and how long do you keep logs?

::::deep[Solution to Exercise 1]
**Loki** on object storage, keeping about 14 days. The reading pattern is filtering by service and time, which is Loki's strength; 20GB a day on EFK needs several ES nodes with SSDs and someone owning shards, ILM and upgrades. Labels are just `namespace`, `app`, `level`; the `traceId` stays in the JSON line. If deep search or audit requirements show up, consider EFK for that slice of logs.
::::

## Summary

- Metrics: Prometheus + Grafana + Alertmanager is close to the default.
- Logs: Loki is cheap, light and filters by label; EFK searches full text and analyses well but is heavy.
- Traces: Tempo is cheap because it keeps no full index; link metrics, logs and traces with exemplars and the traceId.
- Small teams build in the order metrics → alerts → logs → traces.

Related interview questions: [Loki and LogQL](https://steelreed.com/en/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/) · [EFK on Kubernetes](https://steelreed.com/en/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/) · [Tempo and exemplars](https://steelreed.com/en/interview/devops/tempo-traces-exemplars-metrics-to-logs/) · [silences and Karma](https://steelreed.com/en/interview/devops/alertmanager-silences-karma-alert-fatigue/) · [central logging for hundreds of services](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/).

## Useful phrases for interviews

- "Metrics tell us something is wrong, traces tell us where, logs tell us why."
- "We picked Loki because we filter by service and time, and it runs on object storage."
- "High-cardinality values like user IDs stay in the log line, not in labels."
- "Exemplars take us from a latency spike straight to the slow trace."
- "We'd move logs to EFK only if we needed full-text search for audit or security."
