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
    - "Time series explode into the millions; Prometheus eats RAM, slows down or OOMs"
    - "Prometheus drops the label automatically"
  answer: 2
  why: "Every distinct label combination is its own time series, kept in RAM. Labels with unbounded values (user_id, email, raw URLs) multiply the series count into the millions."
  wrong:
    - "Compression only shrinks samples. Every series still needs its place in the index and in RAM."
    - "Each series costs memory of its own; 2 million users times the other labels means gigabytes, not a few MB."
    - "Prometheus keeps every label it scrapes. Dropping one takes your own `metric_relabel_configs`."
---

## Short answer

Prometheus **pulls**: on a schedule it calls each target's `/metrics` (Spring Boot: `/actuator/prometheus`), finding targets via **service discovery**. **Cardinality** is the number of time series, the product of each label's values; an **unbounded** label blows up RAM.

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

## 1. Pull vs push?

Like a teacher calling the register: whoever doesn't answer is absent. With push you wait for students to report; silence could mean absent or forgot.

- Pull: dead targets are obvious, and `curl /metrics` lets you check by hand.
- A job that runs for seconds can finish before a scrape: use Pushgateway or push via OpenTelemetry.

## 2. Finding and stopping high cardinality

```promql
topk(10, count by (__name__) ({__name__=~".+"}))
```

- This finds the metrics with the most series; then check which label causes it.
- Fix the app: use URI templates; drop labels with `metric_relabel_configs`.
- Set `sample_limit` per job so one broken app can't take down Prometheus; over the limit the whole scrape fails (`up == 0`), it isn't trimmed.

## Follow-up questions

- **Long-term storage?** Prometheus keeps short-term data on local disk; for long-term use Thanos, Mimir or VictoriaMetrics.
- **Need to debug per user?** Put `user_id` in logs and traces, not metrics.
- **Prometheus OOMs after a release?** A new label holds raw URLs and series explode: find it with `topk`, drop the label, fix the app.
- **Trap:** "Prometheus died from scraping too many targets." It's usually the number of series, not targets.
