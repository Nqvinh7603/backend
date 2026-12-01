---
title: "How does distributed tracing work: traces, spans, and how context propagates between services?"
level: mid
access: pro
order: 530
subtopic: observability
tags: [observability, tracing, opentelemetry]
posts: [distributed-tracing-opentelemetry]
related: [opentelemetry-sampling-and-async-propagation, sync-vs-async-service-communication]
quiz:
  question: "The Order service calls Payment over HTTP. How does Payment know which trace its span belongs to?"
  options:
    - "It reads the W3C `traceparent` header from Order and starts a child span in that trace"
    - "It generates a new trace id and the tracing backend stitches spans together by timestamp"
    - "It looks up the current trace id in a database shared by both services"
    - "It reads the trace id from Order's logs through the central logging system"
  answer: 0
  why: "Context travels between services in the `traceparent` header; the receiver creates a child span with the same trace id, parented to the caller's span. A new trace id splits the trace into fragments that cannot be joined."
---

## Short answer

A **trace** is the whole journey of one request (one **trace id**); a **span** is one piece of work in it, with a parent span. Context travels between services in the **W3C `traceparent`** header, and the receiver creates a child span with the same trace id.

```mermaid
sequenceDiagram
  participant G as Gateway
  participant O as Order
  participant P as Payment
  G->>O: traceparent: trace abc, span 1
  O->>P: traceparent: trace abc, span 2
  P-->>O: span 3 is child of span 2
```

**3 points to say:**

1. **Trace** = the journey, **span** = a piece of work with timing, attributes and a **parent span**.
2. Propagate with **W3C `traceparent`** on HTTP and **message headers** on Kafka; the **OTel agent** instruments automatically, the **Collector** decouples services from the backend.
3. **Metrics** say something is wrong, **traces** say where it is slow, **logs** give details; the **trace id** ties all three.

## 1. How is context propagated?

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id (32 hex)--------------- parent span id - flags (sampled)
```

- `tracestate` carries vendor-specific data.
- **Kafka**: context goes in the message headers.
- **In-process**: context lives in a ThreadLocal, so it must be **carried over when switching to another executor**.

## 2. What does the OpenTelemetry Java agent do?

- Injects bytecode at class load and **creates spans automatically** for Spring MVC, JDBC, Kafka, HTTP clients.
- Propagates across headers and executors; puts `trace_id` into **MDC**; exports over **OTLP**; configured with `OTEL_*`.
- The cost: slower startup, and it **doesn't work with native images**: there, use the OTel starter or **Spring Boot 4**'s `spring-boot-starter-opentelemetry`; pick only one approach.

## 3. What is the Collector for?

- Receives data and handles **batching, retries, scrubbing sensitive data, sampling**.
- Routes to one or more backends; **switching backends needs no service redeploy**.

## 4. From a user's error report to the cause?

1. The error response returns a `traceId` (in a ProblemDetail).
2. Open the trace and find spans with **status Error** and spans **taking the most time**.
3. Filter logs by `trace_id`: logs carry the trace id **even when the trace wasn't sampled**.

## Follow-up questions

- **Which span attributes should you set?** Follow semantic conventions (`http.route`, `db.system`); avoid high-cardinality values in span names.
- **Which propagation standard?** W3C everywhere, including the gateway and message brokers.
- **Can you trace 100% of requests?** Production usually does **head sampling** at a few percent, or **tail sampling** in the Collector to keep every failed or slow trace.
- **Is Spring Cloud Sleuth still used?** No; since Spring Boot 3 it has been replaced by **Micrometer Tracing** (bridging to OpenTelemetry or Brave).
- **Trap:** "Tracing replaces logs." Traces give structure and timing; error details still live in logs and span events.

::::deep[A child span starts before its parent?]
That's **clock skew** between two machines. Each span's duration is still correct (measured on one machine); only the relative position across machines is off. Run NTP/chrony on every node, and don't draw conclusions from a few milliseconds of offset between services; compare span durations, not absolute start times.
::::

::::deep[Reading a waterfall: find the bottleneck by self time]
```text
trace abc-123  GET /api/orders/123                    290 ms
├─ gateway                                             10 ms
├─ user-service                                         5 ms
└─ order-service                                      200 ms
   ├─ payment-service                                  50 ms
   └─ inventory-service                                30 ms
```

`order-service` takes 200 ms but its two child spans account for only 80 ms, so its **self time** (time spent in itself) is 120 ms: suspect its own DB queries or processing before blaming the children. Two independent child spans running sequentially also hint that they could run in parallel. Tracing often exposes **hidden dependencies** too: a service calling another that nobody on the team knew about.
::::
