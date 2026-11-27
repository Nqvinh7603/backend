---
title: "With OpenTelemetry, do you choose head or tail sampling, how do you keep traces across Kafka, and how do you control cost?"
level: senior
access: pro
order: 210
tags: [opentelemetry, sampling, tracing, kafka]
posts: [distributed-tracing-opentelemetry]
related: [distributed-tracing-trace-span-propagation, kafka-dual-write-outbox]
---

## Short answer

Head sampling decides at the start of a trace from the trace id: cheap, traces are always complete, but blind to errors. Tail sampling decides in the Collector after seeing the whole trace: it keeps errors and slow requests but costs memory and is stateful. Across Kafka, carry `traceparent` in message headers; with an outbox, store it on the row so the relay can restore it. Cost sits in service CPU/heap and in network/storage per span; control it with sampling, low cardinality, TTLs and before/after measurements.

## Deep dive

### Sampling

- **Head** (`parentbased_traceidratio`, e.g. 10%): the first service decides, and the sampled flag travels in `traceparent` so every service agrees. Defaults differ: Spring Boot keeps 10% (`management.tracing.sampling.probability`), the Java agent 100% (`parentbased_always_on`).
- **Tail** (the Collector's `tail_sampling` processor): every span must reach the Collector; you need trace-id-aware routing (load-balancing exporter) so all spans of a trace hit the same instance, and a wait long enough (`decision_wait` ~10 seconds).
- In practice: at low volume keep 100% with a short TTL; at high volume use tail sampling to keep errors, slow requests, critical flows and a few percent of the rest, with head sampling in front if the Collectors can't cope.

### Async propagation

- Kafka: the producer puts `traceparent` in headers (the agent does it), the consumer creates a child span.
- Outbox: the original request only writes the DB; the relay runs on another thread with no context, so it must read `traceparent` from the outbox row.
- Batch consumers: use **span links**, because a span can't have several parents.

### Cost

- Service: instrumentation CPU and heap, agent startup time, export queues.
- Network and storage: spans × requests.
- Controls: disable instrumentation that produces noise spans, templated span names (`GET /orders/{id}`), low-cardinality attributes, backend TTLs, monitoring dropped spans. Export is async and batched, so a dead Collector doesn't slow requests; the price is lost spans.

## Tips & follow-ups

- Follow-up: "How much memory does tail sampling need?" → proportional to spans/second × `decision_wait`; estimate it and set a `memory_limiter`.
- Senior angle: the sampling policy must always keep traces with errors, since those are the ones you need when investigating.
- Logs always carry the trace id even when spans weren't sampled, so you can still filter logs.
- **Common misconception:** sampling 1% independently in each service. If services don't follow the parent's decision, traces come out fragmented.
