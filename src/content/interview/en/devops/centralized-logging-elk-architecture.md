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

Apps write **JSON logs to stdout**, an agent on each node (Fluent Bit, Vector) collects them, pushes them through **Kafka** as a buffer, then into **Elasticsearch** or **Loki**. Cost is controlled by **expiring logs by age**.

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

## 1. What does the data flow look like?

Like a post office: each house drops letters in a box (stdout), the carrier collects them (agent), letters pile up at a sorting depot when busy (Kafka), then get filed (Elasticsearch).

```text
app (stdout JSON) → Fluent Bit → Kafka → Logstash/Vector → Elasticsearch → Kibana
```

- **Kafka** holds logs when the store behind it is slow; without it, a spike loses logs or slows the app.
- **Shared format**: `service`, `level`, `traceId`, UTC time the same in every service.

## 2. What if Elasticsearch runs out of disk?

1. **Stop the bleeding**: delete the oldest indexes; ES goes read-only by itself at 95% disk.
2. **Cut the input**: find the noisiest services, turn off DEBUG, drop useless fields.
3. **Tier by age**: new logs on fast disks, old ones on cheap storage, delete after 7–30 days.

## 3. When choose Loki?

Loki indexes only labels (service, time) and keeps content in object storage, so it's **much cheaper**. It fits when you mostly filter by service and time.

## Follow-up questions

- **Why not SSH in and `grep`?** Many services, many replicas; when a pod dies, its logs go with it.
- **Alerting on error counts from logs?** Use metrics; cheaper and faster.
- **One service's logs vanish?** A field has the wrong type, so ES rejects its documents: share one schema, alert on rejects.
- **Trap:** "Keep every log on fast disks to be safe." Most logs are never read after a few days.
