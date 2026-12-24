---
title: "Running EFK on Kubernetes: Fluent Bit, Fluentd or Logstash? How do you merge multi-line Java stack traces and survive a slow Elasticsearch?"
level: senior
order: 760
subtopic: observability
access: pro
tags: [efk, fluent-bit, elasticsearch, kibana, kubernetes, logging]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, logging-tap-trung-elk-va-structured-log]
related: [centralized-logging-elk-architecture, loki-promtail-labels-logql-vs-elasticsearch, logging-levels-stdout-structured, log-disk-full-journald-logrotate-docker]
quiz:
  question: "Elasticsearch is slow for 20 minutes. Fluent Bit buffers in memory with `Mem_Buf_Limit 5MB`. What happens to the logs?"
  options:
    - "Fluent Bit switches to writing into Kafka"
    - "Nothing is lost because Kubernetes keeps container logs forever"
    - "The input pauses; if log files rotate away meanwhile, the unread part can be lost"
    - "Elasticsearch refuses connections, so logs pile up in the app"
  answer: 2
  why: "Hitting Mem_Buf_Limit pauses the tail input. The kubelet rotates container log files (10MB by default), so unread lines can be lost. Use `storage.type filesystem` to buffer on disk."
  wrong:
    - "Fluent Bit writes only to its configured outputs; it does not switch systems when the destination is slow."
    - "The kubelet rotates log files by size and keeps only a few; older ones are deleted."
    - "The app just writes to stdout and never talks to Elasticsearch. Logs sit in node files; the jam is in Fluent Bit."
---

## Short answer

**Fluent Bit** runs as a **DaemonSet** on every node, tails container logs, adds pod metadata and ships to **Elasticsearch**; you read it in **Kibana**.

| Agent | Written in | RAM | Use when |
|---|---|---|---|
| Fluent Bit | C | tens of MB | collecting on every node |
| Fluentd | Ruby | hundreds of MB | a middle aggregation tier, many plugins |
| Logstash | JVM | around a GB | complex transforms, already on Elastic |

**3 points to say:**

1. Fluent Bit on the node, heavy processing in a middle tier.
2. One-line JSON from the app is the cleanest.
3. Buffer on disk, with limits, and watch retries.

## 1. Scenario: logs missing right when you need them

- **Symptom:** a traffic spike, and Kibana is empty for exactly the 15 minutes you need.
- **Cause:** Elasticsearch is overloaded and returns `429`. Fluent Bit buffers in memory, stops reading when full; the kubelet rotates the log file and the unread part is gone.
- **Fix:** `storage.type filesystem`, a cap on buffer size, an alert on failed retries. For hour-long outages, add Kafka.
- **What to say:** "A log pipeline has to survive a slow store behind it."

## 2. Key config

```ini
[SERVICE]
    storage.path      /var/fluent-bit/state
[INPUT]
    Name              tail
    Path              /var/log/containers/*.log
    Tag               kube.*
    multiline.parser  cri
    storage.type      filesystem
[FILTER]
    Name              multiline
    Match             kube.*
    multiline.key_content log
    multiline.parser  java
[FILTER]
    Name              kubernetes
    Match             kube.*
[OUTPUT]
    Name              es
    Match             kube.*
    Host              elasticsearch
    Retry_Limit       10
    storage.total_limit_size 5G
```

The `multiline` filter with the `java` parser merges a stack trace into one record. Better still: Spring Boot 3.4+ logs JSON with `logging.structured.format.console=ecs`.

## Follow-up questions

- **Index design?** Data streams + ILM: delete after 14–30 days; avoid a small index per app, which means too many shards.
- **What to watch?** The `fluentbit_output_retries_failed_total` metric and `429` errors from Elasticsearch.
- **Trap:** keeping the default memory buffer and assuming "no logs are lost". See [central logging for hundreds of services](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/).
