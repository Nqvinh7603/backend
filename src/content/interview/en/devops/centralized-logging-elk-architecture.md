---
title: "How do you design centralized logging for hundreds of microservices, and what do you do when Elasticsearch fills up?"
level: senior
access: pro_only
order: 750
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
  wrong:
    - "Writing directly means a slow ES slows the apps or forces them to drop logs, exactly during a burst."
    - "Files inside a container vanish when it is replaced, and a burst can fill the disk before anything ships."
    - "DEBUG produces far more logs, which makes the burst worse."
---

## Short answer

Apps write JSON logs to stdout, an agent on each node collects them and sends them through Kafka into Elasticsearch or Loki. Old logs are deleted by age.

```mermaid
flowchart TD
  A["App: JSON to stdout"] --> F["DaemonSet agent<br/>Fluent Bit, Vector"]
  F --> K["Kafka: durable buffer"]
  K --> P["Processing: filter, mask PII"]
  P --> S["ES/OpenSearch or Loki"]
  S --> U["Kibana / Grafana"]
```

**3 points to say:**

1. stdout → agent → Kafka → store.
2. Kafka absorbs log spikes.
3. Every service shares one format.

## 1. How a log line travels from the app to Kibana

`log.error("payment failed")` in the Order service prints one JSON line to stdout. The container runtime writes it to a file on the node, and Fluent Bit reads and ships it:

```text
app (stdout JSON) → Fluent Bit → Kafka → Logstash/Vector → Elasticsearch → Kibana
```

Logs tend to spike exactly when something is wrong. When Elasticsearch can't keep up, they wait in Kafka. If apps wrote straight to Elasticsearch, a slow store would slow them down or force them to drop logs.

Every service has to use the same field names: `service`, `level`, `traceId`, UTC time. That is what lets one `traceId` filter pull up logs from the whole chain.

## 2. What to do when the Elasticsearch disk hits 95%

At this point Elasticsearch switches the indexes on that node to read-only, with deletes still allowed. New logs start being rejected, so work in this order:

1. Delete the oldest indexes to make room right away.
2. Find the noisiest services, turn off DEBUG, drop useless fields.
3. Set an index lifecycle (ILM): fast disks for the first days, then cheap storage, delete after 7–30 days.

## 3. When to choose Loki over Elasticsearch

Elasticsearch indexes the content itself, so text search is fast but eats disk. Loki indexes only labels and keeps the content in object storage, which is much cheaper. If your team mostly filters by service and time range, choose Loki.

## Follow-up questions

- **Why not SSH in and `grep`?** Too many services and replicas, and a deleted pod takes its logs with it.
- **Alerting on error counts from logs?** Use metrics; they are cheaper and faster.
- **One service's logs vanish?** Often a field has the wrong type and Elasticsearch rejects the documents. Share one schema and alert on rejects.
- **Trap:** Keeping every log on fast disks to be safe makes the storage bill climb steadily, while most logs are never read after a few days.
