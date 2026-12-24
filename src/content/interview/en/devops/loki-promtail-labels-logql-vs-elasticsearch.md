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
  question: "The team adds a `user_id` label to every log line sent to Loki so they can filter by user. A few days later Loki is slow and eats RAM. Why?"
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

**Elasticsearch** indexes the **whole content** of each log: fast search, but heavy on disk and RAM. **Loki** indexes only **a few labels** and keeps compressed content on object storage, so it's cheap.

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

## 1. Scenario: Loki slows down after a small change

- **Symptom:** Grafana queries time out, ingesters eat RAM, logs report the stream limit being exceeded.
- **Cause:** someone added a `user_id` label in the log agent's config. Every user became its own stream.
- **Fix:** drop the label, keep `user_id` in the JSON line, filter with `| json`.
- **What to say:** "Labels are only for low-variety values like app, namespace and level."

## 2. LogQL basics

```logql
{namespace="prod", app="order-api"} |= "timeout"            # pick streams, filter text
{app="order-api"} | json | status >= 500                     # parse JSON, filter on fields
{app="order-api"} | json | user_id = "42"                    # high-variety values live in the line
sum by (app) (rate({namespace="prod"} |= "ERROR" [5m]))      # errors per second, as a metric
```

The narrower the `{...}` selector, the faster the query. `{namespace="prod"} |= "abc"` over 7 days scans nearly everything.

## Follow-up questions

- **When is Elasticsearch still the pick?** Fast full-text search over large volumes, complex aggregations, or logs that security and audit teams treat as data.
- **Is Promtail still a thing?** No: it reached end of life on 2 March 2026. Use **Grafana Alloy** (`alloy convert` migrates the config); Fluent Bit and Vector can also ship to Loki. The label rules don't change.
- **Trap:** "Loki is cheap, so label freely." It's cheap only when labels are few; see [central logging for hundreds of services](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/).
