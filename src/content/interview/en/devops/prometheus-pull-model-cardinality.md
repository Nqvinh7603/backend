---
title: "How does Prometheus pull metrics? What is high cardinality and why does it take Prometheus down?"
level: mid
access: pro
order: 830
subtopic: sre
tags: [prometheus, observability, metrics]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [golden-signals-red-use, promql-rate-irate-histogram-quantile, prometheus-grafana-slo-alerting]
quiz:
  question: "A developer adds a `user_id` label to `http_requests_total` to ease debugging. There are 2 million users. What happens?"
  options:
    - "Nothing, Prometheus compresses well"
    - "It costs a few extra MB"
    - "Time series grow into the millions; Prometheus uses more RAM, slows down or OOMs"
    - "Prometheus drops the label automatically"
  answer: 2
  why: "Every distinct label combination is its own time series, kept in RAM. Labels with unbounded values (user_id, email, raw URLs) multiply the series count into the millions."
  wrong:
    - "Compression only shrinks samples. Every series still needs its place in the index and in RAM."
    - "Each series costs memory of its own; 2 million users times the other labels means gigabytes, not a few MB."
    - "Prometheus keeps every label it scrapes. Dropping one takes your own `metric_relabel_configs`."
---

## Short answer

Prometheus pulls metrics: on a schedule it calls each target's `/metrics` (Spring Boot: `/actuator/prometheus`). Cardinality is the number of time series; one label with unbounded values is enough to blow up RAM.

| Label | Values | OK? |
|---|---|---|
| `method`, `status` | a few dozen | yes |
| `uri="/orders/{id}"` | a few dozen | yes |
| `uri="/orders/123"` | unbounded | no |
| `user_id`, `email`, `trace_id` | unbounded | no |

**3 points to say:**

1. Pull means you know when a target dies (`up == 0`).
2. Each label combination is a series.
3. Labels only take bounded values.

## 1. Pulling metrics and detecting dead targets

On schedule, Prometheus sends `GET /actuator/prometheus` to every pod and gets back a text page. If a pod doesn't answer, its `up` becomes 0 and you can alert on that right away. When apps push their metrics, silence is hard to read: dead, or just not sent yet? You can also `curl` the same URL by hand.

A job that lives a few seconds should push through Pushgateway or OpenTelemetry.

## 2. A `user_id` label multiplies time series

With 4 methods and 5 statuses the metric has at most 20 series. Add a `user_id` label with 2 million users and the ceiling is 40 million. Every active series takes RAM and index space, so Prometheus slows down and then OOMs.

## 3. Finding high-cardinality metrics with `topk`

```promql
topk(10, count by (__name__) ({__name__=~".+"}))
```

This lists the 10 metrics with the most series; from there, check which label is growing. Fix it in the app: remove the label, and record URLs as a template like `/orders/{id}`. While you wait for the release, block the whole metric in `metric_relabel_configs` with `action: drop`.

Also set `sample_limit` per job. An app that goes over it loses its entire scrape (`up == 0`), but Prometheus stays alive.

## Follow-up questions

- **Where do you keep metrics long term?** Prometheus keeps short-term data on its own disk; for long-term use Thanos, Mimir or VictoriaMetrics.
- **What if you need to debug per user?** Put `user_id` in logs and traces.
- **Prometheus OOMs right after a release?** Suspect a new label holding raw URLs. Run the `topk` above, block that metric, then fix the app.
- **Trap:** Removing targets when Prometheus runs out of RAM usually doesn't help. Count the series first; a single app can bring it down.
