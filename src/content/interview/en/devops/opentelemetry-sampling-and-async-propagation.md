---
title: "With OpenTelemetry, do you choose head or tail sampling, how do you keep traces across Kafka, and how do you control cost?"
level: senior
access: pro
order: 560
subtopic: observability
tags: [opentelemetry, sampling, tracing, kafka]
posts: [distributed-tracing-opentelemetry]
related: [distributed-tracing-trace-span-propagation, kafka-dual-write-outbox]
---

## Short answer

**Head sampling** decides at the start of a trace from the trace id: cheap and traces are always complete, but it can't know which traces will have errors. **Tail sampling** decides in the Collector **after seeing the whole trace**: it keeps errors and slow requests but costs memory and is stateful. Over Kafka, carry **`traceparent` in a header**; with an outbox, **store it in the row** so the relay can restore it. Control cost with sampling, low cardinality and TTLs.

## 1. How do head and tail sampling differ?

| | Head | Tail |
|---|---|---|
| Decided at | The first service | The Collector, once spans arrive |
| Example | `parentbased_traceidratio` 10% | the `tail_sampling` processor |
| Reliably keeps errors | No | Yes |
| Cost | Cheap | Memory, state, routing by trace id |

- Head: the sampled flag travels in `traceparent`, so **every service agrees**.
- Defaults: **Spring Boot** keeps **10%** (`management.tracing.sampling.probability`), the **Java agent** keeps **100%** (`parentbased_always_on`).
- Tail: every span must reach **the same Collector instance** (a load-balancing exporter keyed on trace id), and it must wait long enough (`decision_wait` ~10 seconds).

## 2. Which policy in practice?

- **Low traffic**: keep 100% with a short TTL.
- **High traffic**: tail-sample to keep **errors, slow requests, critical flows** plus a few percent of the rest; add head sampling in front if the Collector can't cope.
- Any policy must **always keep traces with errors**.

## 3. Propagation through async flows?

- **Kafka**: the producer puts `traceparent` in a header (the agent does it), the consumer creates a child span.
- **Outbox**: the original request only writes to the DB; the relay runs on another thread **without context**, so it reads `traceparent` **from the outbox row**.
- **Batch consumers**: use **span links**, since a span can't have several parents.

## 4. Where's the cost, and how do you control it?

- Services: CPU and heap for instrumentation, agent startup, the export queue.
- Network and storage: **spans × requests**.
- Control: disable instrumentation that creates noisy spans, template span names (`GET /orders/{id}`), low-cardinality attributes, backend TTLs, monitor dropped spans.

## Summary

- Head is cheap but blind to errors; tail keeps errors but costs memory.
- Spring Boot defaults to 10%, the Java agent to 100%.
- Kafka: headers; outbox: store `traceparent` in the row; batches: span links.
- Always keep traces with errors.

## Follow-up questions

- **How much memory does tail sampling need?** Proportional to spans/second × `decision_wait`; estimate it and set a `memory_limiter`.
- **Can you still filter logs for unsampled spans?** Yes: logs always carry the trace id.
- **Trap:** "Sample 1% independently in each service." Without following the parent's decision, traces come out fragmented.

::::deep[What if the Collector dies?]
Export runs **asynchronously in batches** (BatchSpanProcessor), so a dead Collector doesn't slow user requests: once the export queue fills, spans are **dropped**. The cost is lost trace data during that time. Monitor dropped-span metrics in the SDK and Collector, run several Collector instances, and set a `memory_limiter` so the Collector refuses data instead of running out of memory.
::::
