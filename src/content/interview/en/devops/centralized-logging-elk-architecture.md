---
title: "How do you design centralized logging for hundreds of microservices, and what do you do when Elasticsearch fills up?"
level: senior
access: pro
order: 530
subtopic: observability
tags: [logging, elk, observability, architecture]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, traceid-mdc-request-logging, logs-metrics-traces-incident-debug]
---

## Short answer

Apps write **JSON to stdout**; a lightweight agent (**Fluent Bit**, Vector) running as a DaemonSet reads container logs, adds Kubernetes metadata and pushes into **a durable buffer (Kafka)** to absorb spikes; a processing tier (Logstash, Vector) filters and **masks sensitive data**, then writes to a store (**Elasticsearch/OpenSearch** or **Loki**), viewed in Kibana/Grafana. Control cost with **a shared schema**, **storage tiers by age**, and retention per log type.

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

## Summary

- JSON stdout → DaemonSet agent → Kafka → processing → store → UI.
- One schema for every service.
- Out of disk: stop the bleeding, cut input, ILM by age, fix mappings.
- Loki is cheaper when label filtering is enough.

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
