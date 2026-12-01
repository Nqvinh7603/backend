---
title: "How do you design centralized logging for hundreds of microservices, and what do you do when Elasticsearch fills up?"
level: senior
access: pro
order: 540
subtopic: observability
tags: [logging, elk, observability, architecture]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, traceid-mdc-request-logging, logs-metrics-traces-incident-debug]
quiz:
  question: "Hundreds of services write logs; occasional log bursts leave Elasticsearch unable to keep up. What do you add to the pipeline to absorb the bursts?"
  options:
    - "Kafka as a durable buffer between the log agents and the processing tier"
    - "Have each app write logs straight to Elasticsearch over HTTP"
    - "Write logs to a file inside the container and ship them when idle"
    - "Lower the log level to DEBUG to see more during the overload"
  answer: 0
  why: "Kafka holds logs durably while the store behind it is slow, so bursts do not lose logs. If apps write straight to ES, a slow ES slows the apps down and logs get dropped."
---

## Short answer

The app writes **JSON to stdout**, a **DaemonSet** agent (Fluent Bit, Vector) collects it, pushes through **Kafka** as a buffer, a processing tier filters and **masks PII**, then writes to **Elasticsearch/OpenSearch or Loki**. Cost is controlled with a **shared schema**, **age-based tiering** and retention per log type.

```mermaid
flowchart TD
  A["App: JSON to stdout"] --> F["DaemonSet agent<br/>Fluent Bit, Vector"]
  F --> K["Kafka: durable buffer"]
  K --> P["Processing: filter, mask PII"]
  P --> S["ES/OpenSearch or Loki"]
  S --> U["Kibana / Grafana"]
```

**3 points to say:**

1. The flow is **stdout → DaemonSet agent → Kafka → processing → store → UI**; Kafka absorbs log **spikes**.
2. A **shared schema** for every service (JSON, `traceId`, UTC); masking PII in processing is only the **second layer**.
3. Disk full: stop the bleeding, cut input, **age-based ILM** (hot → warm → cold), fix the mapping; if you only filter by label, **Loki** is cheaper.

## 1. What does the data flow look like?

```text
app (stdout JSON) → Fluent Bit (DaemonSet) → Kafka → Logstash/Vector → Elasticsearch → Kibana
```

- **A shared schema** (e.g. ECS): `service`, `env`, `level`, `traceId`, `@timestamp` the same in every service; otherwise cross-service queries are useless and mappings explode.
- **Kafka** decouples sources from the store: when ES is slow or under maintenance, logs queue instead of being lost or clogging nodes.
- **Multi-tenancy**: indices per service group or data streams, quotas per team.

## 2. ES is out of disk, growing 2 TB/day: what now?

1. **Stop the bleeding**: delete/close the oldest indices, temporarily reduce replicas on hot indices; ES makes indices **read-only** past the **flood-stage watermark (95%)**.
2. **Cut the input**: find the noisiest services/loggers (aggregate by `service`), turn off DEBUG, sample success logs, drop useless fields; usually **20% of sources produce 80% of the volume**.
3. **ILM**: roll over by size (~50 GB/shard), **hot → warm → cold/frozen** (snapshots to S3), delete after 7–30 days by type; keep audit logs longer in cheap storage.
4. **Mappings**: disable indexing for fields you never search, avoid dynamic mapping for free-form fields, don't make shards too small.

## 3. When do you choose Loki over ES?

- Loki **indexes only labels** and stores content in object storage → **much cheaper**.
- It fits when you mostly **grep by service and time** and don't need complex full-text search.

## Follow-up questions

- **What do you ask before designing?** Retention, acceptable latency (seconds or minutes), budget, who queries it.
- **Alert on error counts from logs?** Use metrics: cheaper and faster.
- **Why not SSH into the machines and `grep`?** Dozens of services, each with many replicas; when a pod dies its in-container logs go with it; one request scatters logs across several services.
- **Trap:** "Keep every log in the hot tier, just in case." Most logs are never read after a few days.

::::deep[Why tiny shards hurt, and where to mask PII]
Every shard costs heap and management overhead on the master; tens of thousands of small shards (daily indices × many services × little data) **slow the whole cluster** even at modest total size. Size-based rollover keeps shards at tens of GB. Masking PII in the processing tier is only **the second line of defence**; the first is the app not logging PII at all.
::::

::::deep[Four application-side rules that make central logs worth having]
1. **Structured JSON**: separate fields (`user_id`, `amount`) instead of concatenated strings. Spring Boot 3.4+ ships `logging.structured.format.console=ecs` (or `logstash`), no extra encoder needed.
2. **A `traceId` on every log line**: Micrometer Tracing puts it in the MDC. Without it, the log store is just "a bigger pile of logs".
3. **UTC timestamps, ISO 8601**: with logs from several regions in local time, correlating events goes wrong easily.
4. **Stable field names**: don't generate dynamic keys like `request_8f3a`, because each new key becomes a mapping field and the cluster slowly bloats.

Also: use an asynchronous appender when logging heavily, and never write passwords, tokens or card numbers from the code in the first place.
::::
