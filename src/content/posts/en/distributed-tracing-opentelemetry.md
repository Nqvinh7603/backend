---
title: "Distributed tracing with OpenTelemetry: traces, spans, traceparent and sampling"
description: "A customer says booking a room took 3 seconds. The request crossed five services and no log line can be tied to another. How a trace id follows a request over HTTP, across threads and through Kafka, how to set it up in Spring Boot 4, and how many traces to keep."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [opentelemetry, distributed-tracing, traceparent, sampling, otel-collector]
---

:::summary
Tracing gives each request an id, and every service on the way records its own piece of work under that id. Traces tend to break where nobody carries the id along: another thread, Kafka, an outbox table. Spring Boot 4 keeps only 10% of traces by default, so decide which ones you want to keep before the day you need one particular failed request.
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

A customer writes that booking a room took 3 seconds. That request went through the gateway, booking-service, payment-service, a Kafka topic and then notification-service. Five services write five streams of logs. Open any of them and there are thousands of lines for that minute, with nothing to say which ones belong to this customer.

## One id follows the request

The first service to receive the request creates an id, the trace id. From then on, each piece of work, such as an HTTP call or sending a message, is recorded as a span: when it started, how long it took, and which span called it. Collect all spans with the same trace id, arrange them by parent and child, and you have the picture of that one request, with the 3 seconds in plain sight.

The id travels from service to service in the `traceparent` header:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

The four parts are the version, the trace id, the id of the calling span, and a flag that says whether this trace is being kept. It is a W3C standard, so a service written in Go or Node.js reads it too. If the format is wrong, the receiver quietly ignores it and starts a new trace, so don't glue this string together by hand.

```mermaid
flowchart LR
  G["gateway"] -->|"traceparent"| B["booking"]
  B -->|"traceparent"| P["payment"]
  G & B & P -->|"OTLP"| C["Collector: sampling"]
  C --> S["Storage + UI"]
```

## Turning it on in Spring Boot 4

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

With the dependency and this config, HTTP calls coming in and going out get spans, and log lines gain `[traceId-spanId]`. The condition is that your HTTP client is made from the `RestClient.Builder` Spring gives you. Nobody adds the header to a client you create with `new`.

The other way is to run the app with OpenTelemetry's Java agent (`-javaagent`). It covers more libraries without touching your code, but it doesn't work with native images. For a Spring Boot 4 app I would start with the starter, and consider the agent only when spans are missing for a library that matters. Pick one, because running both records everything twice.

Name spans after the route template, `GET /bookings/{id}`, and put the real id in an attribute. If the name contains the id, every booking gets a name of its own and you can no longer group them to compare.

## Where traces break

Inside a process, the trace id sits in a `ThreadLocal`, which means it is attached to the running thread. When the work jumps to another thread, the id stays behind. The line `propagate-context: true` takes care of `@Async` on Spring Boot's executor. An executor you made yourself has to be wrapped by you.

Through Kafka, the id travels in the message headers. Spring Kafka can do this, but it is off by default and has to be turned on at both ends: `spring.kafka.template.observation-enabled` for the sender and `spring.kafka.listener.observation-enabled` for the receiver.

The hardest one to notice is an outbox table. The request writes a message to the table and answers the customer, and some time later another job reads the table and sends it. By then the original request is long over and the job knows nothing about its trace. To join them, store `traceparent` in the table with the message and put it back in the header when you send.

## How many to keep

At 2,000 requests a second, recording everything is about 3.5 TB a day. That is why Spring Boot keeps 10% by default. The first service decides and the others follow, which is called head sampling. It is cheap, and a trace that is kept is kept whole. The weak point is that nobody knows yet whether the request will be slow or fail, so the customer with the 3-second booking has a nine in ten chance of leaving no trace at all.

Tail sampling waits until the trace is finished. The Collector keeps every trace with an error, every trace over 2 seconds, and around 5% of the rest. For that, the app has to send everything, so `probability: 1.0`, and all spans of one trace have to reach the same Collector. With several Collectors you need another layer in front that splits by trace id, which is one more thing to look after.

With a few hundred requests a second, I would keep 100% and set a short retention. Tail sampling is worth building when you are bigger than that and need to look up every error. Either way, return the `traceId` in error responses, so that when a customer complains you have something to paste into the search box.

## Exercises

### Exercise 1: Review a filter that forwards `traceparent`

The gateway runs no agent. An AI writes a filter for it that "keeps the trace intact across services": read the incoming `traceparent`, create one if it's missing, and send that same header on to booking-service. The gateway receives `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. What should the outgoing header look like, and what is wrong with the filter?

::::deep[Solution to Exercise 1]
The gateway has to create a span of its own with a new id, say `53995c3f42cd8ad8`, and send `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`. The trace id and the flag stay the same, and the third part is the gateway's span.

The filter forwards the header unchanged, so booking-service gets the wrong parent. The trace is still in one piece, but the gateway has vanished from it and nobody can see the time spent there.

Fix it with `W3CTraceContextPropagator`, or run the agent in the gateway. If you still build the string yourself, remember that a span id of all zeros is invalid and makes the receiver ignore the whole header.
::::

### Exercise 2: The trace stops at Kafka

The trace of `POST /bookings` ends at the span `send booking-created`, and the notification-service part shows up as a separate trace. It started after an AI "cleaned up" the sending code into an outbox relay. What could cause it, and how do you check?

::::deep[Solution to Exercise 2]
First see whether the message has the header: `kafka-console-consumer --property print.headers=true`. If `traceparent` isn't there, the relay is at fault, because it reads the table and sends without carrying anything along. Store `traceparent` in the outbox table when writing, and set it as a header when sending.

If the header is there and the trace is still split, look at the receiver: has notification-service turned on observation for its listener?

If the consumer reads in batches, the split is normal. One span handles messages from many requests, so it can't have a single parent, and the instrumentation uses span links instead. Open the link and you are in the original trace.
::::

Tracing an LLM call has a few things of its own: see [Observability for LLM calls](https://steelreed.com/en/posts/observability-cho-llm-call/).

## Useful phrases for interviews

- "Metrics told us something was wrong; the trace told us where; the logs of that span told us why."
- "Context propagation breaks whenever work hops to another thread or goes through a queue without headers."
- "We use parent-based sampling so every service respects the decision made at the entry point."
- "Tail sampling lets us keep every failing or slow trace while storing only a few percent of the rest."
- "All spans of a trace have to reach the same collector, so we load-balance by trace ID."
- "Span names use the route template; concrete IDs go into attributes to keep cardinality low."
- "We return the trace ID in error responses, so support can hand us the exact trace."
- "We never put personal data in baggage, because it's propagated to every downstream call."
