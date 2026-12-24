---
title: "How does Grafana Tempo store traces cheaply? How do you jump from metrics to traces to logs in Grafana?"
level: senior
order: 770
subtopic: observability
access: pro_only
tags: [tempo, tracing, grafana, exemplars, observability]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, distributed-tracing-opentelemetry]
related: [distributed-tracing-trace-span-propagation, loki-promtail-labels-logql-vs-elasticsearch, logs-metrics-traces-incident-debug, opentelemetry-sampling-and-async-propagation]
quiz:
  question: "A Grafana dashboard shows `/checkout` p99 jumping to 3 seconds. You want to click straight into one slow request's trace. What do you enable?"
  options:
    - "Add a `trace_id` label to the `http_server_requests` metric"
    - "Exemplars: the histogram stores sample traceIds, Grafana shows them as dots that link to Tempo"
    - "Raise Prometheus retention to 1 year"
    - "Write every trace to Elasticsearch and search by time"
  answer: 1
  why: "An exemplar attaches a sample traceId to the histogram without creating new series. A `trace_id` label on the metric explodes cardinality and takes Prometheus down."
  wrong:
    - "One `trace_id` per request turns every request into a new time series; cardinality explodes and Prometheus runs out of RAM."
    - "Retention only keeps metrics longer; a metric is still an aggregate and points to no single request."
    - "A time search returns thousands of traces with no link to the p99 point, and storing every trace in Elasticsearch is costly."
---

## Short answer

**Tempo** keeps compressed spans on **object storage** with no full index: it looks traces up by **traceId**, and TraceQL searches scan blocks. Keeping lots of traces stays cheap. The real value is **linking the three signals** in Grafana.

```mermaid
flowchart LR
  M["p99 spike<br/>Prometheus"] -->|"exemplar"| T["Slow trace<br/>Tempo"]
  T -->|"trace to logs"| L["Request logs<br/>Loki"]
  L -->|"derived field"| T
```

**3 points to say:**

1. Tempo is cheap: object storage, no full index.
2. Exemplars link metrics to traces.
3. Every log line needs the traceId.

## 1. Scenario: jumping to logs shows nothing

- **Symptom:** an exemplar opens the slow trace, but "Logs for this span" is empty.
- **Cause:** logs write a `trace_id` field while the query and the derived-field regex look for `traceId`. Or logs from `@Async` threads lose the traceId because the MDC isn't carried over.
- **Fix:** agree on one field name; propagate context through executors (Micrometer context propagation).
- **What to say:** "The links only work when every signal shares the same traceId."

## 2. Wiring the links

| Link | Setup |
|---|---|
| metric → trace | app emits exemplars, Prometheus runs with `--enable-feature=exemplar-storage` |
| trace → log | Tempo datasource enables trace to logs, pointing at Loki |
| log → trace | Loki datasource adds a derived field |
| trace → metric | Tempo metrics-generator builds RED metrics from spans |

```yaml
# Loki datasource provisioning
jsonData:
  derivedFields:
    - name: traceId
      matcherRegex: '"traceId":"(\w+)"'
      datasourceUid: tempo
      url: "$${__value.raw}"
```

## Follow-up questions

- **No traceId at hand?** TraceQL: `{ resource.service.name = "checkout" && duration > 2s && status = error }`.
- **Too many traces?** Tail sampling in the OpenTelemetry Collector: keep error and slow traces, sample the rest.
- **Trap:** making `trace_id` a metric label or a Loki label: cardinality explodes. See [logs, metrics and traces in an incident](https://steelreed.com/en/interview/devops/logs-metrics-traces-incident-debug/).
