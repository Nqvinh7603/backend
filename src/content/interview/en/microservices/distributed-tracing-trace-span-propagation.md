---
title: "How does distributed tracing work: traces, spans, and how context propagates between services?"
level: junior
access: pro
order: 100
tags: [observability, tracing, opentelemetry]
posts: [distributed-tracing-opentelemetry]
related: [opentelemetry-sampling-and-async-propagation, sync-vs-async-service-communication]
---

## Short answer

A trace is the whole journey of one request, identified by a trace id; a span is one unit of work in it (an HTTP call, a query) with start, end, attributes and a parent span. Context travels between services in the W3C `traceparent` header; the receiver creates a child span with the same trace id. Metrics tell you whether the system is healthy, traces show where a slow request spent its time, logs give detail at one point; the trace id ties all three together.

## Deep dive

### Propagation

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id (32 hex)--------------- parent span id - flags (sampled)
```

`tracestate` carries vendor-specific data. With Kafka the context lives in message headers. In-process the context sits in a ThreadLocal, so it must be carried over when work hops to another executor.

### OpenTelemetry Java agent and Collector

- The agent instruments bytecode at class load, creating spans for Spring MVC, JDBC, Kafka, HTTP clients; propagates context across headers and executors; puts `trace_id` in the MDC; exports via OTLP. Configured with `OTEL_*`. Trade-offs: slower startup, no native image support (use the OTel starter there, or Spring Boot 4's `spring-boot-starter-opentelemetry`; pick only one).
- The Collector receives data and handles batching, retries, scrubbing sensitive data, sampling, and routing to one or more backends; switching backend needs no service redeploy.

### From a user's error report to the root cause

The error response returns a `traceId` (in a ProblemDetail). Open the trace, find the span with Error status and the spans eating time, then filter logs by `trace_id`. Logs carry the trace id even when the trace wasn't sampled.

### A child span starts before its parent?

Clock skew between two machines. Each span's duration is still correct (measured on one host); only the relative placement is off. Run NTP/chrony and don't draw conclusions from a few milliseconds of cross-service offset.

## Tips & follow-ups

- Follow-up: "Which span attributes should you set?" → follow semantic conventions (`http.route`, `db.system`), keep high-cardinality values out of span names.
- Standard investigation order: metric alert → trace to narrow down → logs of that exact span.
- Senior angle: agree on one propagation standard (W3C) across every service, including gateways and brokers.
- **Common misconception:** tracing replaces logs. Traces give structure and timing; error details still live in logs and span events.
