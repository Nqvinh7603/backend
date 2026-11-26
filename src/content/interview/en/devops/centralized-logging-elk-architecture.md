---
title: "How do you design centralized logging for hundreds of microservices, and what do you do when Elasticsearch fills up?"
level: senior
access: pro
order: 230
tags: [logging, elk, observability, architecture]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, traceid-mdc-request-logging, logs-metrics-traces-incident-debug]
---

## Short answer

Apps write JSON to stdout; a lightweight agent (Fluent Bit, Vector) runs as a DaemonSet, reads container logs, adds Kubernetes metadata and pushes into a durable buffer (Kafka) to absorb spikes; a processing tier (Logstash, Vector) filters and masks sensitive data, then writes to a store (Elasticsearch/OpenSearch or Loki), viewed in Kibana/Grafana. Control cost with a shared schema, tiered storage by age and retention by log type.

## Deep dive

### Data flow

`app (stdout JSON) → Fluent Bit (DaemonSet) → Kafka → Logstash/Vector → Elasticsearch → Kibana`

- **Shared schema** (e.g. ECS): `service`, `env`, `level`, `traceId`, `@timestamp` identical across services; otherwise cross-service queries are useless and mappings explode.
- **Kafka** decouples sources from the store: if ES is slow or in maintenance, logs queue up instead of being lost or clogging nodes.
- **Multi-tenancy:** indices per service group or data streams, quotas per team.

### Elasticsearch disk full, growing 2 TB a day

1. **Stop the bleeding:** delete or close the oldest indices, temporarily drop replicas on hot indices; ES makes indices read-only past the flood-stage watermark (95%).
2. **Cut ingest:** find the noisiest services/loggers (aggregate by `service`), turn off DEBUG, sample success logs, drop useless fields; typically 20% of sources produce 80% of the volume.
3. **ILM:** roll over by size (~50 GB/shard), hot → warm → cold/frozen (snapshots on S3), delete after 7–30 days by type; keep audit logs longer in cheap storage.
4. **Mappings:** disable indexing for fields nobody searches, avoid dynamic mapping for free-form fields, and do not make shards too small (too many shards slow the whole cluster).
5. Consider Loki (indexes labels only, content in object storage) when you mostly grep by service and time; it is far cheaper.

## Tips & follow-ups

- Strong signal: clarify requirements before designing — retention, acceptable latency (seconds or minutes), budget, who queries.
- Logs do not replace metrics: counting errors for alerts belongs in metrics, which are cheaper and faster.
- Mask PII in the processing tier as a second line of defence after the application.
- **Common misconception:** keep every log in the hot tier "just in case"; most logs are never read after a few days.
