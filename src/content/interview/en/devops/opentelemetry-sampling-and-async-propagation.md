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

With low traffic, keep everything. With high traffic, use tail sampling at the Collector: keep every failed or slow trace and a few percent of the rest. Head sampling is cheaper.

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

## 1. Head sampling decides at the first service

With head sampling, the first service to receive the request decides on the spot whether to keep the trace and writes a flag into `traceparent`. Later services follow it, so a kept trace has all its spans.

Spring Boot keeps 10% by default, so out of ten failed requests, nine on average have no trace to look at. The OpenTelemetry Java agent keeps 100% by default.

## 2. Tail sampling decides at the Collector

Tail sampling sends every span to the Collector. It holds them in memory until `decision_wait` is over and then judges: traces that failed, ran slow or belong to a critical flow are kept, plus a few percent of the others.

All spans of a trace must reach the same Collector, so you need a layer in front that balances by trace id. With low traffic, skip all this, keep 100% and delete after a few days.

## 3. Passing `traceparent` through Kafka and an outbox

An HTTP client adds `traceparent` for you, but with a Kafka message something has to put it in the headers. The consumer reads the header and creates a child span.

With an outbox, store `traceparent` in the row itself, because by the time another thread sends it the request's context is gone. A consumer that processes 100 messages in one go uses span links to point at each trace, since a span has only one parent.

## Follow-up questions

- **Does a dead Collector slow requests down?** No. Spans are sent in batches on a separate thread, and a full queue drops spans.
- **If a trace wasn't kept, can you still find its logs?** Yes, logs still carry the trace id.
- **Trap:** Let each service pick its own random 1% and a trace across two services has both halves in only 1 of 10,000 requests.
