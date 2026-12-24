---
title: "With OpenTelemetry, do you choose head or tail sampling, how do you keep traces across Kafka, and how do you control cost?"
level: senior
access: max
order: 790
subtopic: observability
tags: [opentelemetry, sampling, tracing, kafka]
posts: [distributed-tracing-opentelemetry]
related: [distributed-tracing-trace-span-propagation, kafka-dual-write-outbox]
quiz:
  question: "You want to always keep 100% of traces with errors but only a few percent of normal ones. Which sampling do you need?"
  options:
    - "Head sampling at the first service, since it knows upfront which traces fail"
    - "10% head sampling in each service, each deciding on its own"
    - "Tail sampling in the Collector, after seeing all spans of the trace"
    - "No sampling, then delete normal traces by hand every day"
  answer: 2
  why: "Head sampling decides at the start, so it cannot know which traces will fail; tail sampling decides after seeing the whole trace, but all spans of a trace must reach the same Collector. Each service deciding on its own leaves broken traces."
  wrong:
    - "When a trace starts nothing has happened yet, so the first service cannot know the request will fail."
    - "With each service deciding alone, traces end up with missing spans, and error traces are still dropped at random."
    - "You still pay to send and store 100% of traces, plus a daily manual cleanup that does not scale."
---

## Short answer

**Head sampling** decides at the first service: cheap, but it **can't know which traces will fail**. **Tail sampling** decides at the Collector **after seeing the whole trace**: it keeps every error and slow request, at a memory cost.

```mermaid
flowchart TD
  S["First service"] -->|"head: sampled flag<br/>in traceparent"| D["Later services follow"]
  D --> L["LB exporter by trace id"]
  L --> C["Collector waits for spans<br/>decision_wait, default 30 s"]
  C -->|"error, slow"| K["Keep 100%"]
  C -->|"the rest"| P["Keep a few %"]
```



**3 points to say:**

1. Head is cheap but blind to errors.
2. Tail reliably keeps failed traces.
3. Async flows must carry `traceparent`.

## 1. How do head and tail differ?

Like choosing articles to save: head decides from the headline alone; tail reads the whole article first, so important ones are always kept.

| | Head | Tail |
|---|---|---|
| Decided at | the first service | the Collector, once spans arrive |
| Always keeps failed traces | no | yes |
| Cost | cheap | memory; all spans must reach one Collector |

- Head: the decision travels in `traceparent`, so **every service follows the first one**. Services deciding on their own break traces into pieces.
- Defaults: Spring Boot keeps **10%**, the Java agent **100%**.

## 2. Which policy?

- **Low traffic**: keep 100%, delete after a few days.
- **High traffic**: tail keeps **every error, slow request and critical flow**, plus a few percent of the rest.

## 3. Context across async flows?

- **Kafka**: the producer puts `traceparent` in message headers; the consumer creates a child span.
- **Outbox**: store `traceparent` in the outbox row, since the thread sending later has no context.
- **Batch processing**: use **span links**, because a span can't have several parents.

## Follow-up questions

- **Does a dead Collector slow requests?** No; spans are exported in async batches, and a full queue drops spans.
- **Can you filter logs for unsampled spans?** Yes, logs still carry the trace id.
- **Trap:** "Each service samples 1% on its own." Traces break into pieces.
