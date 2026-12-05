---
title: "Distributed tracing with OpenTelemetry: traces, spans, traceparent and sampling"
description: "How to debug a request that crosses a gateway, booking, payment and Kafka: traces and spans, the W3C traceparent header, choosing between Spring Boot 4's spring-boot-starter-opentelemetry, the Java agent and the OTel starter, OTLP and the Collector, head vs tail sampling with a Collector config that was actually run, linking logs to traces, and reviewing AI-written tracing config."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [opentelemetry, distributed-tracing, traceparent, sampling, otel-collector]
---

:::summary
```mermaid
flowchart LR
  G["gateway"] -->|"traceparent"| B["booking"]
  B -->|"traceparent"| P["payment"]
  G & B & P -->|"OTLP"| C["Collector: sampling"]
  C --> S["Storage + UI"]
```

- A **trace** is one request's journey (`trace_id`, 16 bytes); a **span** is one piece of work (`span_id`, 8 bytes, with a parent).
- A correct `traceparent`: `00-<trace 32 hex>-<parent span 16 hex>-<flags>`, lowercase hex; malformed headers are ignored.
- Context lives in a `ThreadLocal`: it's lost across threads, brokers or outboxes unless something carries it.
- Spring Boot 4 has `spring-boot-starter-opentelemetry`, keeping 10% of traces by default; the Java agent covers more libraries. Pick one.
- Head sampling is cheap but misses errors; tail sampling keeps errors but makes the Collector stateful, routed by trace id.

**Read on if:** you have three or more services calling each other, or you're about to review AI-written tracing and sampling config.
:::

::::sheet
### Traces and spans
A **trace** is one request's journey (`trace_id`, 16 bytes). A **span** is one piece of work in it (`span_id`, 8 bytes) that knows its parent, so spans form a tree.

| Signal | Answers |
| --- | --- |
| Metric | Is the system healthy? |
| Log | What happened at one spot? |
| Trace | Where did the request go, where was it slow? |

### The traceparent header
The caller sends context in the W3C **`traceparent`** header: four lowercase hex fields. A malformed one is silently ignored and **the trace splits in two**.

```text
00-0af7651916cd43dd8448eb211c80319c
  -b7ad6b7169203331-01
version-trace id (32 hex)
  -parent span (16 hex)-flags (01 = sampled)
```

### Where context gets lost
Inside a process the context lives in a **`ThreadLocal`**. It is lost whenever work hops threads or leaves the process without someone carrying it.

- `ExecutorService`, `@Async`: use `Context.current().wrap(...)`
- Message brokers: context goes in message headers
- Outbox jobs: store `traceparent`, use a span link
- Baggage reaches third parties: no personal data

### OpenTelemetry architecture
Code depends only on the OTel API; the SDK or **Java agent** creates spans and sends them over **OTLP** to a Collector that batches, filters and samples.

```mermaid
flowchart TD
  A["App: API + SDK or Java agent"] -->|"OTLP 4317 / 4318"| C["OTel Collector"]
  C --> S["Storage: ClickHouse, Tempo"]
  S --> U["UI: SigNoz, Grafana"]
```

### Head or tail sampling
Keeping everything is about 3.5 TB/day at 2,000 requests/s, so you **sample**. Head decides when the trace starts, tail decides after seeing the whole trace.

| | Head | Tail |
| --- | --- | --- |
| Decides at | First service | Collector |
| Pro | Cheap, complete traces | Keeps errors and slow requests |
| Con | Blind to errors | Stateful, route by trace id |

### Remember
- The trace id links metrics, traces and logs via MDC.
- Use `parentbased_*` everywhere; set the ratio only at the entry point.
- Return `traceId` in error responses to jump to the trace.
- Pick one: agent, starter or Micrometer Tracing.
### Interview points
- What's in `traceparent`? → Version, trace id, parent span id, flags.
- Head vs tail sampling? → Head is cheap but error-blind, tail keeps errors but is stateful.
- Why do traces break across thread pools? → Context sits in a ThreadLocal; wrap the executor.
### Common mistakes
- Span name `GET /bookings/123`: cardinality explodes; use the route template.
- Hand-built `traceparent` as `<trace>-<span>`: the receiver ignores it.
- A different sampling ratio per service leaves gaps in traces.
::::

## 1. The problem

A customer says booking takes 3 seconds. The request goes gateway → booking-service → payment-service → Kafka → notification-service; five services write five separate log streams, and no line says which request it belongs to.

## 2. Key idea

Each service only sees its own part. You need an id that follows the request across every boundary, with each step recording its parent: like a parcel's waybill, where every depot stamps in and out times plus the waybill number. The header standard is **W3C Trace Context**, so Go, Node.js, .NET and proxies all read the same `traceparent`.

| Boundary | Context travels via | Usually breaks because |
| --- | --- | --- |
| HTTP, gRPC | the `traceparent` header | hand-built headers, clients created with `new` and no instrumentation |
| Another thread in the process | a wrapped `ThreadLocal` | `@Async`, unwrapped custom executors |
| Kafka, RabbitMQ | message headers | a hand-written outbox relay, batch consumers |

### 2.1 What to instrument with, how much to keep?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `spring-boot-starter-opentelemetry` | Spring Boot 4 apps, config in `application.yml` | you need spans for libraries without Micrometer Observation support |
| The OTel Java agent | broad library coverage, no code changes | native images, another APM agent already present |
| Head sampling `parentbased` | always on, rate set only at the gateway | every error trace must be kept |
| Tail sampling in the Collector | keep every error, slow and payment trace | a few hundred requests/s: keeping 100% with short retention is cheaper |

**One** instrumentation per service: the agent plus a starter means duplicate spans and two trace ids per request. Span names are route templates (`GET /bookings/{id}`); ids go in attributes.

## 3. In Spring Boot

```yaml
# build: org.springframework.boot:spring-boot-starter-opentelemetry
spring:
  application:
    name: booking-service            # becomes service.name
  task:
    execution:
      propagate-context: true        # @Async carries the trace
management:
  tracing:
    sampling:
      probability: 0.1               # 10% by default, applies to root spans only
  opentelemetry:
    tracing:
      export:
        otlp:
          endpoint: http://otel-collector:4318/v1/traces
```

Logback logs include `[traceId-spanId]`. Build HTTP clients from the injected `RestClient.Builder`, never `new`. Other languages: Go uses `go.opentelemetry.io/otel` and `otelhttp`; Node.js has `@opentelemetry/auto-instrumentations-node`.

::::deep[Tail sampling and running the Collector]
- Tail sampling decides **after** a trace's spans have arrived, so every span of a trace must reach the **same** Collector. Two tiers: agent Collectors (sidecar, DaemonSet) with a `loadbalancing` exporter keyed on `traceID`, then a group of Collectors running `tail_sampling`.
- SDKs must send 100% of spans to the Collector: on Spring Boot 4 set `probability: 1.0`, since the default is 10%.
- A common policy: keep 100% of error traces, 100% above 2 seconds, 100% touching `payment-service`, 5% of the rest.
- Watch `otelcol_processor_tail_sampling_*` metrics and Collector memory; under overload add head sampling at the gateway.
- A `redaction` processor strips emails and tokens from attributes before storage.
::::

## 4. Working with AI

**Hand to AI:** Collector config, test traffic (one failing, one slow, one successful request), summarizing a long waterfall into "slow where, waiting on whom".

**Check yourself in AI-written code:**

- [ ] One instrumentation per service; never `-javaagent` plus a starter.
- [ ] No hand-built `traceparent`; HTTP clients come from instrumented builders.
- [ ] Span names are route templates without ids.
- [ ] A `parentbased` sampler everywhere; you know the default is 10% (Spring) or 100% (agent).
- [ ] `@Async`, custom executors and outbox relays all carry context.

## 5. Exercises

### Exercise 1: Review a `traceparent` forwarding filter

The gateway runs no agent. The AI wrote a filter that "keeps the trace across every service": read the incoming `traceparent`, generate one if missing, and send **that exact header** to booking-service. The gateway receives `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. What should the outgoing header look like, and where is the filter wrong?

::::deep[Solution 1]
- Trace id `4bf92f3577b34da6a3ce929d0e0e4736`, parent span `00f067aa0ba902b7`, flags `01`: sampled.
- The gateway must create its own span with a new span id, e.g. `53995c3f42cd8ad8`, and send `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`: same trace id, with the **gateway's** span as parent.
- Forwarding the header unchanged gives booking-service the wrong parent, so the span tree is missing the gateway level. Fix: use `W3CTraceContextPropagator` or run the agent; never build the string by hand.
- An all-zero parent id is invalid: the header is ignored and a new trace starts.
::::

### Exercise 2: Read a trace broken at Kafka

In the UI, the `POST /bookings` trace stops at the `send booking-created` span; notification-service's work shows up as a separate trace. It started after the AI "cleaned up" message sending into an outbox relay. List the causes and how to check.

::::deep[Solution 2]
- Messages carry no `traceparent`: check with `kafka-console-consumer --property print.headers=true`. The outbox relay reads the DB and sends, so the original request's context is gone. Fix: store `traceparent` in the outbox table on write, and put it back in the header on send.
- notification-service has Kafka instrumentation disabled: check its startup logs.
- Batch consumers: one span processes messages from many traces, so instrumentation uses **span links** instead of parent–child; follow the link to the original trace.
::::

## Summary

- A trace is the journey, a span is one piece with a parent; `traceparent` carries context over HTTP and messages.
- Context is lost across threads, brokers and outboxes unless carried.
- One instrumentation per service; span names are route templates.
- Head sampling is cheap but misses errors; tail sampling needs routing by trace id.
- Spring Boot 4 keeps 10% by default; tail sampling needs SDKs sending 100%.

Further reading: [Observability for LLM calls](/en/posts/observability-cho-llm-call).

## Useful phrases for interviews

- "Metrics told us something was wrong; the trace told us where; the logs of that span told us why."
- "Context propagation breaks whenever work hops to another thread or goes through a queue without headers."
- "We use parent-based sampling so every service respects the decision made at the entry point."
- "Tail sampling lets us keep every failing or slow trace while storing only a few percent of the rest."
- "All spans of a trace have to reach the same collector, so we load-balance by trace ID."
- "Span names use the route template; concrete IDs go into attributes to keep cardinality low."
- "We return the trace ID in error responses, so support can hand us the exact trace."
- "We never put personal data in baggage, because it's propagated to every downstream call."
