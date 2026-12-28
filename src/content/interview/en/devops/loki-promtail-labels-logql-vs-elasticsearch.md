---
title: "How do Loki and Promtail differ from Elasticsearch? What are LogQL basics and the label cardinality trap?"
level: mid
order: 740
subtopic: observability
access: pro
tags: [loki, promtail, logging, logql, observability]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, logging-tap-trung-elk-va-structured-log]
related: [centralized-logging-elk-architecture, efk-kubernetes-fluent-bit-multiline-backpressure, prometheus-pull-model-cardinality]
quiz:
  question: "The team adds a `user_id` label to every log line sent to Loki so they can filter by user. A few days later Loki is slow and uses a lot of RAM. Why?"
  options:
    - "Loki doesn't support numeric labels"
    - "Promtail sends duplicate logs when a new label appears"
    - "Loki has to build a full-text index for every label"
    - "Every `user_id` value creates its own stream: millions of tiny streams bloat the index and memory"
  answer: 3
  why: "Loki splits streams by label combination. A label with millions of values creates millions of tiny streams with fragmented chunks. Keep such values in the log line and filter with `|=` or `| json`."
  wrong:
    - "Label values in Loki are strings and may hold digits or letters; the problem is how many distinct values there are."
    - "A new label does not make Promtail send duplicates; each line is still sent once, just into a different stream."
    - "Loki does not index log content, only labels; full-text indexing is what Elasticsearch does."
---

## Short answer

Elasticsearch indexes the full content of every log, so search is fast but heavy on hardware. Loki indexes only a few labels and keeps compressed content on object storage, which is cheap.

| | Elasticsearch | Loki |
|---|---|---|
| Index | full text, every field | labels only (app, namespace, level) |
| Storage | cluster SSDs | object storage (S3, GCS), cheap |
| Rare word over 30 days | fast | slow (scans chunks) |
| Agent | Fluent Bit, Logstash | Grafana Alloy (Promtail is end-of-life) |

**3 points to say:**

1. Loki indexes labels, not content.
2. High-variety values (`user_id`) stay in the line.
3. Filter by label first, then by text.

## 1. A `user_id` label creates too many Loki streams

Grafana queries time out, ingesters eat RAM, and Loki's own logs say the stream limit was exceeded. Trace it back to the latest change and you find a `user_id` label in the agent config, added to make filtering by user easier.

Loki groups logs into streams by label combination. An app with 3 pods and 4 levels has at most 12 streams. Add `user_id` with 100,000 users and that can reach 1,200,000, each holding a few lines, so compression is poor and the index swells.

The fix is to drop the label, keep `user_id` in the JSON line and filter at query time. Labels should have few values, like app, namespace and level.

## 2. Writing LogQL queries: pick streams, then filter content

```logql
{namespace="prod", app="order-api"} |= "timeout"            # pick streams, filter text
{app="order-api"} | json | status >= 500                     # parse JSON, filter on fields
{app="order-api"} | json | user_id = "42"                    # high-variety values live in the line
sum by (app) (rate({namespace="prod"} |= "ERROR" [5m]))      # errors per second, as a metric
```

The `{...}` part picks streams through the index, so the narrower it is, the less data gets read. That is why `{namespace="prod"} |= "abc"` over 7 days is so slow: it reads the logs of every app in prod. Add `app` and shorten the time range first, then filter text.

## Follow-up questions

- **When is Elasticsearch still the pick?** When you must find arbitrary text fast in large volumes, or security and audit teams need complex aggregations.
- **Is Promtail still in use?** It shouldn't be: it reached end of life on 2 March 2026. Move to Grafana Alloy, whose `alloy convert` command migrates the config.
- **Trap:** Adding labels freely because Loki is cheap is how it stops being cheap. See [central logging for hundreds of services](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/).
