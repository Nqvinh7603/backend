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

A trace is a request's whole journey, with one trace id. A span is one piece of work inside it. The `traceparent` header carries the trace id to the next service.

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

## 1. Passing the trace id in the `traceparent` header

Order sends Payment:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id------------------------ parent span ---- sampled
```

Payment reads this header, keeps the trace id, starts a new span and records `00f067aa0ba902b7` as its parent. If Payment made up its own trace id, its part would become a separate trace that can't be joined back.

Over Kafka, `traceparent` travels in the message headers. When a request from the internet brings its own `traceparent`, don't trust it; start a new trace at the gateway.

## 2. Keeping trace context across threads

Inside a process the context lives in a ThreadLocal. Hand work to an executor you created and its spans stand alone, so wrap the executor to carry the context along.

The OpenTelemetry Java agent does that for common executors, creates spans for Spring MVC, JDBC, Kafka and HTTP clients, and puts `trace_id` in the MDC so logs can print it. To configure it in Spring Boot code instead, use Micrometer Tracing, which replaced Sleuth in Boot 3. Pick one of the two; running both tends to give you duplicate spans.

Send spans through a Collector. It filters, samples and forwards them to the backend, so changing backends needs no service redeploy.

## 3. Finding an error by `traceId`

Paste the customer's `traceId` into Grafana Tempo or Jaeger and look for the failed span or the one taking most of the time. Once you know which service broke, filter the logs by that same `trace_id` and read the exception.

## Follow-up questions

- **Trace 100% of requests?** Usually only a few percent are sampled, but all failed or slow traces are kept.
- **Trace breaks right after the gateway?** Often the gateway sends B3 headers while services read only `traceparent`; put everything on W3C.
- **Trap:** Cut back on logs because you have tracing, and you'll know which Payment span failed but not why. The details are still in the logs.
