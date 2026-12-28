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
  why: "An exemplar attaches a sample traceId to the histogram without creating new series. A `trace_id` label on the metric pushes cardinality too high and can crash Prometheus."
  wrong:
    - "One `trace_id` per request turns every request into a new time series; cardinality grows too high and Prometheus runs out of RAM."
    - "Retention only keeps metrics longer; a metric is still an aggregate and points to no single request."
    - "A time search returns thousands of traces with no link to the p99 point, and storing every trace in Elasticsearch is costly."
---

## Short answer

Tempo keeps compressed spans on object storage and looks them up by traceId, so keeping lots of traces stays cheap. Grafana uses that same traceId to link metrics, traces and logs.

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

## 1. Exemplars link metrics to traces

The p99 of `/checkout` jumps to 3 seconds, and the chart has a few small dots on it. Each dot is an exemplar: the traceId of one sample request, stored with the histogram without adding a series. Click it and Grafana asks Tempo for that traceId and opens that slow trace.

Because Tempo looks up by traceId, it needs no full index. The cost shows when you search by condition: TraceQL has to scan blocks, which is slower than a direct traceId lookup.

## 2. Why a trace shows no logs

The trace opens, but "Logs for this span" returns nothing. The usual reason is a name mismatch: logs write `trace_id` while the query and the regex look for `traceId`. Pick one name and use it in every service.

If only the logs from `@Async` methods are missing, the traceId was dropped at the thread switch, since the MDC doesn't follow along. Use Micrometer context propagation on the executor.

## 3. Configuring the links between metrics, traces and logs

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

- **How do you search without a traceId?** TraceQL: `{ resource.service.name = "checkout" && duration > 2s && status = error }`.
- **Too many traces?** Tail sampling in the OpenTelemetry Collector: keep error and slow traces, sample the rest.
- **Trap:** Make `trace_id` a metric label and every request creates a series, until Prometheus runs out of RAM. A Loki label blows up the same way. See [logs, metrics and traces in an incident](https://steelreed.com/en/interview/devops/logs-metrics-traces-incident-debug/).
