---
status: hidden
title: "How does distributed tracing work: traces, spans, and how context propagates between services?"
level: mid
access: pro
order: 730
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
  wrong:
    - "A new trace id means a different trace; backends join spans by trace id and parent span id, not by time."
    - "No such database exists; the context travels inside each request, so there is nothing to look up."
    - "Logs reach the central system seconds late and cannot be tied to the request in hand; context must travel with the request."
---

## Short answer

A **trace** is a request's whole journey, with one **trace id**; a **span** is one piece of work in it. The **`traceparent`** header carries the trace id to the next service, which creates a child span.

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

1. Trace is the journey, span one piece.
2. `traceparent` carries the trace id.
3. A hop that drops it splits the trace.

## 1. How does context travel?

Like a parcel's tracking number: every depot logs its leg under the same number, so looking up the number shows the whole journey.

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id------------------------ parent span ---- sampled
```

- HTTP: the `traceparent` header. Kafka: message headers.
- A `traceparent` from the internet is untrusted: start a new trace at the edge.
- Inside a process, context lives in a ThreadLocal, so it must be carried over when switching executors.

## 2. Who creates spans?

- The **OpenTelemetry Java agent** creates spans for Spring MVC, JDBC, Kafka, HTTP clients, and puts `trace_id` into logs.
- Spring Boot uses **Micrometer Tracing** (Sleuth was dropped in Boot 3).
- A **Collector** receives data, filters, samples, then sends it to a backend; changing backends needs no service redeploy.

## 3. From a bug report to the cause?

1. The error response includes the `traceId`.
2. Open the trace, find the **failed** span or the span **taking most of the time**.
3. Filter logs by `trace_id` for details.

## Follow-up questions

- **Trace 100% of requests?** Usually only a few percent are sampled, but all failed or slow traces are kept.
- **A new trace id in every service?** The trace breaks into pieces that can't be joined.
- **Trace breaks right after the gateway?** It sends B3 headers while services read only `traceparent`: use one propagator (W3C) everywhere.
- **Trap:** "Tracing replaces logs." Traces show where time goes; error details still live in logs.
