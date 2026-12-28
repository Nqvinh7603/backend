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

Fluent Bit runs as a DaemonSet on every node, reads container logs, adds pod metadata and ships them to Elasticsearch, and you read them in Kibana.

| Agent | Written in | RAM | Use when |
|---|---|---|---|
| Fluent Bit | C | tens of MB | collecting on every node |
| Fluentd | Ruby | hundreds of MB | a middle aggregation tier, many plugins |
| Logstash | JVM | around a GB | complex transforms, already on Elastic |

**3 points to say:**

1. Fluent Bit on the node, heavy processing in a middle tier.
2. One-line JSON from the app is the cleanest.
3. Buffer on disk, with limits, and watch retries.

## 1. Kibana is empty for the 15 minutes of the incident

Traffic jumps, the apps log heavily, and an overloaded Elasticsearch answers `429`. Fluent Bit holds the unsent logs in memory and stops reading files once it hits `Mem_Buf_Limit`. The apps keep writing, so the kubelet rotates each file at 10 MB and gradually deletes the old ones. Any line Fluent Bit hadn't read by then is gone.

The fix is to buffer on disk with `storage.type filesystem`, cap the size so the node doesn't fill up, and alert on failed retries. To survive an Elasticsearch outage of several hours, put Kafka in between.

## 2. Turning a 40-line stack trace into one record

Read line by line, every `at com.shop…` becomes its own record, which is painful to search in Kibana. In the config below, the `cri` parser rejoins lines the container runtime split, and the `multiline` filter with the `java` parser merges the whole stack trace.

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
    Suppress_Type_Name On
    Retry_Limit       10
    storage.total_limit_size 5G
```

For apps you write yourself, avoid the merging altogether: on Spring Boot 3.4+, `logging.structured.format.console=ecs` makes each log event, stack trace included, one line of JSON.

## Follow-up questions

- **Index design?** Data streams + ILM: delete after 14–30 days; avoid a small index per app, which means too many shards.
- **What to watch?** The `fluentbit_output_retries_failed_total` metric and `429` errors from Elasticsearch.
- **Trap:** A disk buffer can still lose logs. Past 10 retries or 5 GB, Fluent Bit drops data, so you need that alert. See [central logging for hundreds of services](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/).
