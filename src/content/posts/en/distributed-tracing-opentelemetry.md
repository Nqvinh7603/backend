---
title: "Distributed tracing with OpenTelemetry: traces, spans, traceparent and sampling"
description: "How to debug a request that crosses a gateway, booking, payment and Kafka: traces and spans, the W3C traceparent header, choosing between Spring Boot 4's spring-boot-starter-opentelemetry, the Java agent and the OTel starter, OTLP and the Collector, head vs tail sampling with a Collector config that was actually run, linking logs to traces, and reviewing AI-written tracing config."
date: 2026-11-18
area: devops-tooling
level: senior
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

- A trace is one request's journey (16-byte `trace_id`); a span is one piece of work (8-byte `span_id`, with a parent).
- A valid `traceparent`: `00-<trace 32 hex>-<parent span 16 hex>-<flags>`, lowercase hex; the shorthand gets ignored.
- Context lives in a `ThreadLocal`: it's lost across threads, brokers and outboxes unless something carries it.
- Spring Boot 4 ships `spring-boot-starter-opentelemetry`, keeping 10% of traces by default; the Java agent covers more libraries. Pick one.
- Head sampling is cheap but misses errors; tail sampling keeps them, but the Collector is stateful and routes by trace id.

**Read on if:** you have three or more services calling each other, or you're about to review tracing or sampling config an AI wrote.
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

## 1. The real problem

A customer reports that booking took 3 seconds. The request went gateway → booking-service → payment-service → Kafka → notification-service; five services write five separate log streams, and no line says which request it belongs to. The examples come from a homestay project (Spring Boot + the OpenTelemetry Java agent + SigNoz).

## 2. Why a request is hard to follow

**Key idea:** each service only sees its own part; you need an id that travels with the request across every boundary, and every step must record its parent.

**Picture it:** a trace is the waybill of a parcel. Every depot it passes stamps it (a span) with time in and time out, and writes the previous stamp's number on the new one.

```mermaid
sequenceDiagram
  participant C as Client
  participant S1 as Service 1 (agent)
  participant S2 as Service 2 (agent)
  participant OC as OTel Collector
  participant DB as ClickHouse
  participant UI as SigNoz UI
  C->>S1: 0. HTTP request
  Note over S1: 1. create span: trace t1, span s1, parent null
  S1->>S2: 2. HTTP + traceparent (t1, s1)
  Note over S2: 3. create child span: trace t1, span s2, parent s1
  S2-->>S1: 4. response
  S1-->>C: 5. response
  S1-)OC: 6. export spans over OTLP
  S2-)OC: 6. export spans over OTLP
  OC->>DB: write spans
  UI->>DB: query trace t1
```

The header standard is W3C Trace Context, so Go, Node.js, .NET and any proxy in between read the same `traceparent`. Traces break exactly where the context isn't carried across:

| Boundary | Context travels in | Usually breaks because |
| --- | --- | --- |
| HTTP, gRPC | the `traceparent` header | a hand-built malformed header, a client created with `new` and no instrumentation |
| Another thread in the process | a wrapped `ThreadLocal` | `@Async`, a custom executor nobody wrapped |
| Kafka, RabbitMQ | message headers | a hand-written outbox relay, a consumer processing batches |

::::deep[Three signals: metrics, logs and traces]
Metrics tell you something's wrong, a trace shows which request was slow and where, and that span's logs give the details; the trace id ties all three together.

| Signal | Example |
| --- | --- |
| Metrics | p99 latency, errors per second |
| Logs | "payment declined, code=51" |
| Traces | the span tree of one request |

During an incident the usual order is: what just changed → metrics → logs → traces ([incident handling and postmortems](/en/posts/xu-ly-su-co-va-postmortem)).

OpenTelemetry (OTel) covers three kinds of signals (telemetry: data a system reports about itself) under one standard. Metrics answer "is the system healthy, what's the trend?", logs "what happened at this particular point?", traces "where did this request go, where was it slow?".
::::

::::deep[Traces and spans: parts, waterfall, cardinality]
Spans share a trace id and each knows its parent, so they form a tree drawn as a waterfall chart.

| Part of a span | Meaning |
| --- | --- |
| `span_id` (8 bytes), `parent_span_id` | Identity and parent; the root span has no parent |
| **attributes** | Key-value: `http.request.method`, `http.route`, `db.system` |
| **events**, **links** | Points inside the span (an exception); spans in other traces |
| **status** | `Unset`, `Ok` or `Error` |

```text
trace 0af7651916cd43dd8448eb211c80319c                     0ms ......... 820ms
└─ GET /bookings (gateway)                 SERVER   [=============================] 820ms
   └─ POST /bookings (booking-service)     SERVER    [===========================]  790ms
      ├─ SELECT homestay_availability ...  CLIENT     [==]                           45ms
      ├─ POST /payments (payment-service)  CLIENT        [====================]     610ms
      │  └─ POST /payments                 SERVER         [===================]    600ms
      │     └─ POST vnpay.example/init     CLIENT          [=================]     570ms
      └─ send booking-created              PRODUCER                         [=]      8ms
```

One look tells you: 610 of the 790 ms are in payment, nearly all of it waiting on the external payment gateway.

:::pitfall[Span names need low cardinality: use the route template, not the real URL]{level=mid}
`GET /bookings/123`, `GET /bookings/124` produce millions of names (high cardinality): no p99 per endpoint, index memory balloons. Use `GET /bookings/{id}`; put the id in an attribute.
:::

- A span also has a name, a start time and an end time. Events are timestamped points inside the span; links are references to causally related spans in other traces.
- **span kind**: `Server` (handles a synchronous request), `Client` (makes a synchronous call), `Producer` (hands off work to be done later), `Consumer` (processes that work), `Internal` (in-process work, the default).
- Links are common with batch consumers, where one span processes messages from many traces.
- The diagram: the agent in Service 1 creates the root span and sends the context to Service 2 in a header; both export spans to the Collector, which writes them to storage for the UI to query.
- Latency at a third party: what to log for every outbound call and inbound webhook, how to pass `traceparent` to a partner, when to alert as p99 approaches their timeout: [Third-party integration](/en/posts/tich-hop-api-ben-thu-ba).
- High cardinality also drives up storage cost. The Spring MVC instrumentation takes `http.route` from the mapping. Same for metric labels: no user ids, order ids or full URLs.
::::

::::deep[The `traceparent` header and the W3C standard]
The caller sends the context in the W3C `traceparent` header, four fields `version-traceid-parentid-flags`; a malformed header is silently ignored and the trace splits in two.

```text
traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
             │  │                                │                └ trace-flags (01 = sampled)
             │  │                                └ parent-id: 16 hex (8 bytes), the caller's span id
             │  └ trace-id: 32 hex (16 bytes)
             └ version: 00
```

| Rule | Effect |
| --- | --- |
| All-zero `trace-id` or `parent-id` | Invalid: the receiver starts a new trace |
| Lowest bit of `trace-flags` = **sampled** | `parentbased` samplers follow the caller's decision |

:::pitfall[A `traceparent` with only the trace id and span id is malformed and gets ignored]{level=mid}
Send `traceparent: <trace>-<span>` or uppercase hex and the receiver starts a new trace, with no error. Use OTel's propagator instead of concatenating strings.
:::

- Context propagation means carrying the current trace id and span id across a boundary (a service, a thread, a message). The common standard is **W3C Trace Context**: the `traceparent` and `tracestate` headers.
- You often see `traceparent: <trace_id>-<span_id>` in simplified diagrams; that's a shorthand. A valid header, for example `00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01`, is all lowercase.
- `tracestate` carries vendor-specific data as comma-separated `key=value` pairs, up to 32 of them.
- OTel also has a `baggage` header for application key-value pairs (say `tenant=acme`) that travel through every service.
- Passing a request id through a proxy: [Reverse proxying with Nginx](/en/posts/reverse-proxy-nginx-routing).
::::

::::deep[A hand-rolled traceparent parser and generator in plain Java 21]
For learning only; real code uses OTel's `W3CTraceContextPropagator`. I ran it on JDK 21:

```java
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

public record TraceParent(String traceId, String spanId, boolean sampled) {

    private static final Pattern FORMAT =
            Pattern.compile("^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final HexFormat HEX = HexFormat.of();

    /** Parse an incoming header; empty means "start a new trace". */
    public static Optional<TraceParent> parse(String header) {
        if (header == null) return Optional.empty();
        var m = FORMAT.matcher(header.trim());
        if (!m.matches() || m.group(1).equals("ff")) return Optional.empty();
        String traceId = m.group(2), spanId = m.group(3);
        if (traceId.chars().allMatch(c -> c == '0') || spanId.chars().allMatch(c -> c == '0')) {
            return Optional.empty();
        }
        boolean sampled = (Integer.parseInt(m.group(4), 16) & 0x01) == 1;
        return Optional.of(new TraceParent(traceId, spanId, sampled));
    }

    public static TraceParent newRoot(boolean sampled) {
        return new TraceParent(randomHex(16), randomHex(8), sampled);
    }

    /** Child span: same trace id, new span id; the caller's span id becomes our parent. */
    public TraceParent child() {
        return new TraceParent(traceId, randomHex(8), sampled);
    }

    public String header() {
        return "00-" + traceId + "-" + spanId + "-" + (sampled ? "01" : "00");
    }

    private static String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        do { RANDOM.nextBytes(b); } while (allZero(b));
        return HEX.formatHex(b);
    }

    private static boolean allZero(byte[] b) {
        for (byte x : b) if (x != 0) return false;
        return true;
    }

    public static void main(String[] args) {
        String incoming = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";
        var parent = parse(incoming).orElseGet(() -> newRoot(true));
        var child = parent.child();
        System.out.println("parent  " + parent.header());
        System.out.println("child   " + child.header() + " (parent span " + parent.spanId() + ")");
        System.out.println("bad1    " + parse("00-00000000000000000000000000000000-b7ad6b7169203331-01"));
        System.out.println("bad2    " + parse("00-0AF7651916CD43DD8448EB211C80319C-b7ad6b7169203331-01"));
        System.out.println("simple  " + parse("0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331"));
    }
}
```

Output:

```text
parent  00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
child   00-0af7651916cd43dd8448eb211c80319c-6b6d3322f8c71382-01 (parent span b7ad6b7169203331)
bad1    Optional.empty
bad2    Optional.empty
simple  Optional.empty
```

It's stricter than the spec in one way: the spec asks receivers to try parsing headers with a version above `00` using the first four fields, while this code accepts only the version-`00` format.
::::

::::deep[Where context gets lost, and baggage]
Inside a process, the context lives in a `ThreadLocal` (OTel's `Context.current()`); it's lost when work jumps threads or leaves the process.

| Where it's lost | How to carry it |
| --- | --- |
| `ExecutorService`, `CompletableFuture.supplyAsync`, `@Async` | `Context.current().wrap(runnable)`, `Context.taskWrapping(executor)` |
| Message brokers | Message headers (the agent does Kafka, RabbitMQ, JMS) |
| Jobs reading an outbox | Store `traceparent` in the outbox, use a **span link** |

:::pitfall[`baggage` is sent to every downstream service, third parties included]{level=senior}
The propagator adds baggage to every outgoing request, partners and payment gateways included. No emails, phone numbers or tokens; only short values like a tenant id.
:::

- The Java agent wraps common executors for you; only hand-written code needs manual wrapping.
- Wrapping the executor with a `TaskDecorator` to carry MDC and `SecurityContext` too: [CompletableFuture post](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).
- With Kafka, the consumer span's parent is the producer span, so one trace covers the asynchronous part too.
- A scheduled job has no incoming request, so each run is a new trace.
- Baggage is an ordinary HTTP header; personal data in it leaks and makes every request heavier. Fine values: tenant id, A/B experiment name. Consider stripping `baggage` and `traceparent` on calls that leave your system.
::::

## 3. Mental model

**Key idea:** there are only two decisions: what instruments the service, and how many traces to keep. Sampling is decided at the entry point; other services follow.

| Option | Use when | Don't use when |
| --- | --- | --- |
| `spring-boot-starter-opentelemetry` (Spring Boot 4) | a Spring Boot 4 app, config in `application.yml` | you need spans for libraries without Micrometer Observation support |
| The OTel Java agent | you need wide library coverage without code changes | native images, fast startup required, another APM agent already attached |
| The OTel starter (`opentelemetry-spring-boot-starter`) | you can't use the agent but want OTel semantic conventions | you already chose one of the two above |
| `parentbased` head sampling | always on, ratio set only at the gateway | you must be sure to keep every failing trace |
| Tail sampling in the Collector | keep every error, every slow trace, every payment flow | below a few hundred requests/s: keeping 100% with short retention is cheaper |

Three rules:

- **One** way of instrumenting per service. The agent plus a starter means duplicate spans and two trace ids for one request.
- Span names are route templates (`GET /bookings/{id}`); ids go into attributes.
- Keeping everything costs about 3.5 TB/day at 2,000 requests/s: do the math before picking a ratio.

::::deep[Sampling: numbers, head and tail]
Keeping everything costs more than the system being observed; head sampling decides at the start of the trace, tail sampling decides in the Collector after seeing the whole trace.

2,000 requests/s × 20 spans × 1 KB per span (compressed) = 40,000 spans/s, 40 MB/s, about **3.5 TB a day**.

| | Head sampling | Tail sampling |
| --- | --- | --- |
| Where and when it decides | the first service, when the trace starts, from the trace id | the Collector, after seeing (most of) the trace |
| Example | `traceidratio` at 0.1 keeps 10% | keep every error, every trace > 2 s, every payment trace, 5% of the rest |
| Pros | cheap, stateless, complete traces | keeps exactly the traces worth looking at |
| Cons | 90% of failing traces are dropped too | stateful, **all spans of a trace must reach the same Collector** |

:::tradeoff[Head sampling vs tail sampling]{level=senior}
Often combined: generous head sampling (say 50%) to protect the pipeline, then tail sampling to pick what matters. Below a few hundred requests per second, keeping 100% with short retention is cheaper than operating tail sampling.
:::

:::pitfall[Per-service sampling ratios leave holes in traces]{level=senior}
When each service decides independently, traces lose child spans. Use `parentbased_*` everywhere and set the ratio only at the entry point (the gateway).
:::

- Most traces look alike (fast, successful).
- Head: the sampled flag travels in `traceparent`, so services using `parentbased_*` follow the root's decision and traces have no holes. Tail: the Collector holds spans in memory while waiting (`decision_wait`), and all spans of a trace must reach the same Collector instance.
- **Head** (`parentbased_traceidratio` in the SDK): almost free. It decides before knowing the outcome: at 10%, 90% of failing traces are lost, and rare errors may never be recorded.
- **Tail** (the `tail_sampling` processor in the Collector): every span still goes to the Collector (network and CPU in the service), the Collector needs memory for `num_traces` × spans per trace during `decision_wait`, and you need two Collector tiers with a `loadbalancing` exporter routing by trace id.
- Holes example: service A uses `traceidratio` at 10%, service B at 50%, without `parentbased`; a trace A keeps may be dropped by B and vice versa. The root's decision lives in the sampled flag of `traceparent`.
::::

::::deep[A tail-sampling Collector config that was actually run]
I checked the config below with `otelcol-contrib validate` (version 0.114.0) and ran it: I sent four traces (one error, one slow at 3 seconds, one from payment-service, one fast and successful), and the Collector exported only the first three.

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  memory_limiter:            # first in the pipeline: refuse data rather than get OOM-killed
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
  tail_sampling:
    decision_wait: 10s       # wait for the trace's spans to arrive
    num_traces: 50000        # traces held in memory
    policies:                # keep the trace if ANY policy matches
      - name: keep-errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: keep-slow
        type: latency
        latency: { threshold_ms: 2000 }
      - name: keep-payments
        type: string_attribute
        string_attribute: { key: service.name, values: [payment-service] }
      - name: sample-the-rest
        type: probabilistic
        probabilistic: { sampling_percentage: 5 }
  batch:
    send_batch_size: 8192
    timeout: 2s

exporters:
  otlp/backend:
    endpoint: signoz-otel-collector:4317
    tls:
      insecure: true

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, tail_sampling, batch]
      exporters: [otlp/backend]
```

:::pitfall[The `otelcol-contrib` image reads its config from `/etc/otelcol-contrib/config.yaml`]{level=mid}
During my test I mounted the file at `/etc/otelcol/config.yaml`. The Collector ran and accepted data, but tail sampling "did nothing": every trace was exported. It was actually running the image's bundled default config (Jaeger and Zipkin receivers, no sampling), because the contrib image reads `/etc/otelcol-contrib/config.yaml`. Always check the startup log to confirm the pipeline has the processors you declared, or pass `--config` explicitly.
:::
::::

## 4. In Spring Boot

**Key idea:** in Spring Boot 4 one dependency gives you traces and metrics over OTLP; your job is the endpoint, the sampling ratio and carrying context across threads.

```yaml
# build: org.springframework.boot:spring-boot-starter-opentelemetry
spring:
  application:
    name: booking-service            # becomes service.name
management:
  tracing:
    sampling:
      probability: 0.1               # default 10%, applies to root spans only
  opentelemetry:
    resource-attributes:
      deployment.environment: prod
    tracing:
      export:
        otlp:
          endpoint: http://otel-collector:4318/v1/traces
  otlp:
    metrics:
      export:
        url: http://otel-collector:4318/v1/metrics
```

- Logback lines already carry `[traceId-spanId]`; to ship logs over OTLP, add the OTel appender.
- `@Async`: set `spring.task.execution.propagate-context=true`. Build HTTP clients from the injected `RestClient.Builder`, never with `new`.
- Using the Java agent instead? Drop the starter and configure it with `OTEL_*` variables (in the fold below).

Other stacks: Go uses the `go.opentelemetry.io/otel` SDK with `otelhttp`; Node.js has `@opentelemetry/auto-instrumentations-node`; .NET has `OpenTelemetry.Extensions.Hosting`. Same OTLP, same Collector.

::::deep[Spring Boot 4: what the starter configures]
- The `org.springframework.boot:spring-boot-starter-opentelemetry` artifact arrived in Spring Boot 4.0 (the "OpenTelemetry" entry on start.spring.io). It brings `micrometer-tracing-bridge-otel` (Micrometer Observations become OTel spans) and `micrometer-registry-otlp` (metrics sent over OTLP).
- Traces: Spring Boot creates an `OtlpHttpSpanExporter`, or an `OtlpGrpcSpanExporter` when `management.opentelemetry.tracing.export.otlp.transport=grpc`; the default is `http`.
- Sampling: `management.tracing.sampling.probability` defaults to 10%. The sampler, `management.opentelemetry.tracing.sampler`, defaults to `parent-based-trace-id-ratio`: the ratio applies to root spans, children follow the sampled flag. The Java agent is the opposite: it records 100% by default.
- Batching: `management.opentelemetry.tracing.export.max-queue-size` 2048, `max-batch-size` 512, `schedule-delay` 5s, the same defaults as `BatchSpanProcessor`.
- Metrics: `management.otlp.metrics.export.url`, default `http://localhost:4318/v1/metrics`. Spring Boot doesn't configure the OTel metrics API; metrics go through Micrometer.
- Logs: the SDK is set up to export logs via `management.opentelemetry.logging.export.otlp.endpoint`, but Spring Boot doesn't install an appender into Logback or Log4j2. Add `io.opentelemetry.instrumentation:opentelemetry-logback-appender-1.0` (an `-alpha` version) and call `OpenTelemetryAppender.install(openTelemetry)`.
- Spring Boot 4.2: `management.opentelemetry.otlp.endpoint` sets one shared endpoint for traces, metrics and logs.
- `OTEL_*` variables: only a subset is mapped to properties (turn it off with `management.opentelemetry.map-environment-variables=false`). `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES` are merged into the resource; `management.opentelemetry.resource-attributes` wins on conflict. For every variable to work, declare your own `OpenTelemetry` bean with `AutoConfiguredOpenTelemetrySdk`, at the cost of Spring's auto-configuration.
- Log correlation: Spring Boot prints a correlation id from the `traceId` and `spanId` MDC keys; change the format with `logging.pattern.correlation`. The Java agent uses different keys: `trace_id`, `span_id`.
- Context across threads: for `@Async` on the executor Spring Boot creates, set `spring.task.execution.propagate-context`; for your own executor, register a `ContextPropagatingTaskDecorator` bean. Reactor: `spring.reactor.context-propagation=auto`.
- Spring Boot 3.x has no such starter: add Actuator, `micrometer-tracing-bridge-otel` and `opentelemetry-exporter-otlp`, with the endpoint at `management.otlp.tracing.endpoint`. Spring Boot 4 renamed it to `management.opentelemetry.tracing.export.otlp.endpoint`.
- The agent and the OTel starter use OTel semantic conventions; the Spring path uses Micrometer's names. Switching paths means fixing dashboards and alerts.
- OTel has dropped its Zipkin exporter; the OTel + Zipkin auto-configuration is removed in Spring Boot 4.2. Brave + Zipkin uses `spring-boot-starter-zipkin`.
::::

::::deep[OpenTelemetry architecture: API, SDK, agent, Collector]
Your code depends only on the OTel API; the SDK or the Java agent creates spans and sends them over OTLP to a Collector, which batches, filters and samples before storage.

```mermaid
flowchart LR
  subgraph App["Java application"]
    API["OTel API<br/>(called by code)"] --> SDK["OTel SDK<br/>sampler, processor, exporter"]
    AG["Java agent<br/>auto-instruments Spring, JDBC, Kafka..."] --> SDK
  end
  SDK -- "OTLP gRPC :4317<br/>or HTTP :4318" --> COL["OTel Collector<br/>receivers → processors → exporters"]
  COL --> ST[("Storage<br/>ClickHouse / Tempo / Jaeger")]
  ST --> UI["UI<br/>SigNoz / Grafana"]
```

| Component | Role |
| --- | --- |
| API | Create spans, read context; libraries depend on the API only |
| SDK | Sampler, `BatchSpanProcessor`, exporter |
| Java agent | Injects bytecode at class-load time (zero-code) |
| Collector | receivers → processors → exporters |

- OTLP: gRPC (port 4317) or HTTP/protobuf (port 4318). Backends: SigNoz (ClickHouse), Jaeger, Grafana Tempo, or a paid service.
- The agent instruments hundreds of libraries: Spring MVC/WebFlux, JDBC, Hibernate, Kafka, RestTemplate/WebClient, gRPC, Redis clients.
- The Collector is a separate process. Receivers: OTLP, Jaeger, Prometheus. Processors: memory limiter, batch, sampling, removing sensitive attributes. Exporters send to one or more backends.
- ClickHouse is a column store that suits wide, write-heavy span data read by time range.
::::

::::deep[Attaching the Java agent, and its defaults]
Download `opentelemetry-javaagent.jar` and configure it through environment variables. Protocol and port must match; the default sampler records 100% of traces, far too expensive for a busy production system.

```bash
export JAVA_TOOL_OPTIONS="-javaagent:/otel/opentelemetry-javaagent.jar"
export OTEL_SERVICE_NAME=booking-service
export OTEL_RESOURCE_ATTRIBUTES=deployment.environment=prod,service.version=1.4.2
export OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_TRACES_SAMPLER=parentbased_traceidratio
export OTEL_TRACES_SAMPLER_ARG=0.1
java -jar booking-service.jar
```

- Since 2.0, the Java agent exports OTLP over **`http/protobuf`** by default (port 4318); before that it was `grpc` (4317). A config that sets `grpc` with endpoint `:4317` is still correct, as long as protocol and port match.
- Traces, metrics and logs all default to the `otlp` exporter; the default propagators are `tracecontext,baggage`.
- The default sampler is `parentbased_always_on`: it records 100% of traces, fine in development and far too expensive for a busy production system.
- A Collector isn't required: the SDK can send straight to a backend. The OTel docs still recommend running a Collector next to your services so they can offload data quickly and leave retries, batching and filtering of sensitive data to it.
::::

::::deep[Three ways to instrument: the agent, the OTel starter, Spring Boot]
:::tradeoff[The Java agent, the OTel starter, or the Spring Boot starter]{level=senior}
The agent covers the most libraries without code changes; the OTel starter works with GraalVM native images. Spring Boot 4 has `spring-boot-starter-opentelemetry` (Micrometer Tracing + OTLP), supported by the Spring team; on Spring Boot 3 it's Micrometer Tracing via Actuator. Pick one. Running the agent together with a starter (or with the Micrometer bridge) easily produces duplicate spans and two trace ids for one request.
:::

| Option | Pros | Cons |
| --- | --- | --- |
| Java agent | No code changes, widest library coverage | A few seconds of extra startup, hard to debug, no GraalVM native image |
| OTel Spring Boot starter | Configured through `application.yml`, works with native images | Fewer libraries, version tied to the app, pulls in `-alpha` dependencies |
| `spring-boot-starter-opentelemetry` (Spring Boot 4) | Supported by the Spring team, exemplars included, no agent | Spans only for libraries supporting Observation; logs need an extra appender |
| Micrometer Tracing (Spring Boot 3) | Spring Boot 3 default, exemplars included | Depends on libraries supporting Observation |

- **The Java agent** (zero-code): upgraded independently of the app; the extra startup matters for serverless; bytecode instrumentation is hard to debug. The OTel docs call the agent the default choice for Spring Boot.
- **The OpenTelemetry Spring Boot starter**: a build dependency, `io.opentelemetry.instrumentation:opentelemetry-spring-boot-starter`, versioned through the `opentelemetry-instrumentation-bom` BOM. OTel suggests it when the agent won't do: native images, agent startup too slow, a clash with another APM agent, or wanting config in `application.yml`. OTel's guide lists Spring Boot 2.6+ and 3.1+ and does not mention Spring Boot 4; on a Spring Boot 4 app, Spring's own starter is the default choice.
- **Micrometer Tracing**: via Actuator (Spring Boot 3) or `spring-boot-starter-opentelemetry` (Spring Boot 4), bridging to OTel or Brave; aligned with Micrometer metrics and Spring's Observation API.
::::

::::deep[Your own spans: @WithSpan, the OTel API and Micrometer]
Add spans yourself for important business steps, with `@WithSpan` or the OTel API. Call `span.end()` in a `finally`: forget it and the span is never exported.

It needs `opentelemetry-api` and `opentelemetry-instrumentation-annotations`. I didn't run this one because it needs a whole application plus the agent.

```java
@Service
@RequiredArgsConstructor
class PricingService {

    private final Tracer tracer;   // GlobalOpenTelemetry.getTracer("booking") or a bean

    // Option 1: annotation; the agent creates a span named "PricingService.quote"
    @WithSpan
    Money quote(@SpanAttribute("homestay.id") long homestayId, DateRange nights) {
        return compute(homestayId, nights);
    }

    // Option 2: the API, with control over name, attributes, events and status
    Money quoteManual(long homestayId, DateRange nights) {
        Span span = tracer.spanBuilder("pricing.quote")
                .setAttribute("homestay.id", homestayId)
                .setAttribute("pricing.nights", nights.count())
                .startSpan();
        try (Scope ignored = span.makeCurrent()) {      // child of the current request span
            Money total = compute(homestayId, nights);
            span.setAttribute("pricing.total_vnd", total.amount().longValue());
            return total;
        } catch (RuntimeException e) {
            span.recordException(e);
            span.setStatus(StatusCode.ERROR, e.getMessage());
            throw e;
        } finally {
            span.end();                                  // forget end() and the span is never exported
        }
    }
}
```

With `spring-boot-starter-opentelemetry` and no agent, `@WithSpan` does nothing on its own; use Micrometer's `@Observed` (needs an `ObservedAspect` bean) or inject the OTel `Tracer` as in option 2.
::::

::::deep[Linking logs to traces: MDC, JSON logs, flushing on shutdown]
The Java agent puts `trace_id`, `span_id` and `trace_flags` into the Logback/Log4j MDC; print them and you can go from a span to exactly its log lines.

```xml
<!-- logback-spring.xml -->
<pattern>%d{ISO8601} %-5level [%X{trace_id},%X{span_id}] %logger{36} - %msg%n</pattern>
```

| Where the trace id helps | How |
| --- | --- |
| JSON logs | Spring Boot 3.4: `logging.structured.format.console=ecs` or `logstash` |
| Error responses | Return the `traceId` in ProblemDetail ([Error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)) |
| Exemplars | Latency histograms carry trace ids; click a p99 spike to open a trace |

:::til[Spans are exported in batches, and dropped when the queue is full]{level=senior}
`BatchSpanProcessor`: a default queue of 2,048 spans, exported in batches of 512 or every 5 seconds. A slow Collector means new spans are **silently dropped**; flush on shutdown.
:::

- The MDC (Mapped Diagnostic Context) is a per-thread bag of key-value pairs that the logger adds to each line.
- Ship JSON logs over OTLP or a log agent so a span in the UI links straight to its logs. Users or support send the `traceId` back, and engineers open the trace directly.
- Choosing JSON log fields, carrying MDC across thread pools, shipping logs to Elasticsearch or Loki: [centralized logging with ELK and structured logs](/en/posts/logging-tap-trung-elk-va-structured-log).
- Spans are dropped so the application isn't slowed down; watch the SDK's dropped-span metric. The agent flushes with a shutdown hook; with a hand-configured SDK, call `close()`, or the last spans, often those of the request that was failing during shutdown, are lost.
- The Spring Boot path uses the `traceId` and `spanId` MDC keys; change the pattern above to `%X{traceId}`, `%X{spanId}`.
::::

::::deep[Operations: clock skew, sensitive data, cost, retention]
| Issue | What to do |
| --- | --- |
| Clock skew | NTP/chrony; trust span durations |
| Sensitive data | `attributes`/`redaction` processors in the Collector |
| Cost in the service | Measure; `OTEL_INSTRUMENTATION_<NAME>_ENABLED=false` |
| Retention | TTL on the ClickHouse tables |

- When reading a waterfall, trust each span's duration more than the relative position of spans from different machines.
- A few milliseconds of skew makes a child span look like it started before its parent.
- Instrumentation can record SQL (parameters are sanitised by default), URLs with tokens in the query string, headers; filter before data leaves your infrastructure.
- The agent adds a few percent of CPU and some tens of MB of heap. Disable an instrumentation if a library produces lots of tiny spans. Measuring properly (same load, compare p99, not averages): [Performance testing](/en/posts/performance-test-load-stress-soak).
- Traces are valuable for days to a few weeks; don't keep them forever.
::::

## 5. Working with AI

**Key idea:** AI writes tracing config that works on a dev laptop at once; the problems only show up in production: broken traces, duplicate spans, the storage bill.

**Give to the AI:** writing the Collector config, generating test traffic (one failing, one slow, one successful request), summarising a long waterfall into "slow where, waiting on whom".

**Check yourself in AI-written code:**

- [ ] One way of instrumenting per service: not `-javaagent` together with `spring-boot-starter-opentelemetry` or the OTel starter.
- [ ] No hand-built `traceparent`; HTTP clients come from instrumented builders.
- [ ] Span names are route templates, with no ids.
- [ ] A `parentbased` sampler everywhere, the ratio set only at the entry point; you know whether the default is 10% (Spring) or 100% (agent).
- [ ] Custom executors, `@Async` and outbox relays all carry the context.
- [ ] Baggage and attributes hold no emails or tokens; the Collector has a `redaction` processor.
- [ ] Protocol matches port (4317 gRPC, 4318 HTTP); the Collector config passes `otelcol-contrib validate` and the startup log shows the right processors.

**Sample prompt:**

```text
booking-service runs Spring Boot 4, 3,000 requests/s at peak, and sends traces through a Collector.
1. List everything that creates spans: which dependencies, is there a -javaagent. Flag two mechanisms running at once.
2. List where context can be lost: @Async, custom executors, Kafka, the outbox.
3. Estimate trace storage per day with the current sampling (state your spans/trace and KB/span assumptions).
4. Propose a tail-sampling config that keeps every failing trace and every trace over 2 seconds.
Don't change any file until I agree with the lists above.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement: review AI-written code, choose a policy, read a broken trace.

### Exercise 1: Review an AI-written filter that forwards `traceparent`

The gateway runs no agent. An AI wrote a filter to "keep the trace across every service": read the incoming `traceparent`, create one if missing, then send **that same header** on to booking-service. The gateway receives `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`.

- (a) What are the trace id and the caller's span id, and is it sampled?
- (b) What header should go downstream, and where is the filter wrong?
- (c) What if the incoming header is `00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01`?

::::deep[Solution to Exercise 1]
(a) Trace id `4bf92f3577b34da6a3ce929d0e0e4736`, parent span id `00f067aa0ba902b7`, flags `01`, so it's sampled.

(b) The gateway creates its own span with a new span id, say `53995c3f42cd8ad8`, and sends `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`: same trace id, and the parent-id is **the gateway's** span id, not `00f067aa0ba902b7`. The AI's filter forwards the header unchanged, so booking-service's span gets the wrong parent and the tree is missing the gateway level. Fix: use OTel's propagator (`W3CTraceContextPropagator`) or run the agent on the gateway; don't concatenate strings.

(c) An all-zero parent-id is invalid: the gateway ignores the header and starts a new trace with a new trace id. If you see this often, some client or proxy upstream is generating broken headers.
::::

### Exercise 2: Choose the sampling policy the AI proposed

The system peaks at 3,000 requests per second, the budget is about 300 GB of traces per day, traces average 15 spans at 1 KB each. Requirements: never lose a failing trace, be able to see slow requests, keep payment flows complete. The AI offers two options: (A) keep the default `management.tracing.sampling.probability: 0.1` in every service; (B) tail sampling in the Collector. Choose, do the math, and describe the deployment.

::::deep[Solution to Exercise 2]
Option A keeps about 10%, but at random: 90% of failing traces are lost. Choose B.

Keeping everything takes 3,000 × 15 × 1 KB = 45 MB/s, about 3.9 TB/day at peak, more than ten times the budget.

Use tail sampling in the Collector as in section 3: keep 100% of traces with errors, 100% over 2 seconds, 100% touching `payment-service`, and 5% of the rest. If errors and slow requests make up about 2% and payments about 3%, you keep roughly 5% + 0.95 × 5% ≈ 10%, about 380 GB/day if the whole day ran at peak. The daily average is lower, so it fits.

Deployment:

- Tier 1: a Collector agent (sidecar or DaemonSet) with a `loadbalancing` exporter keyed on `traceID`. Tier 2: a pool of Collectors running `tail_sampling`.
- The SDK stays at `parentbased_always_on` so every span reaches the Collector. On Spring Boot 4 that means setting `management.tracing.sampling.probability: 1.0`, because the default is only 10%.
- Watch the `otelcol_processor_tail_sampling_*` metrics and Collector memory; if it gets overloaded, add 50% head sampling at the gateway.
::::

### Exercise 3: Read a trace that breaks at Kafka

In SigNoz, the `POST /bookings` trace stops at the `send booking-created` span; notification-service's processing of the message shows up as a separate trace. It started after an AI "cleaned up" the sending code into an outbox relay. List the possible causes and how to check each.

::::deep[Solution to Exercise 3]
1. notification-service doesn't run the agent, or Kafka instrumentation is disabled: check the agent's startup log.
2. The message has no `traceparent` header: look with `kafka-console-consumer --property print.headers=true`. A common cause: the producer sits behind custom code (an outbox relay reading from the DB and sending, for example), so the original request's context is gone. Fix it by storing `traceparent` in the outbox row and setting it on the header when sending.
3. The consumer processes batches: one span handles messages from many traces, so the instrumentation uses span links instead of a parent-child relation. In the UI you follow the link to reach the original trace.
::::

::::deep[References]
- [W3C Trace Context](https://www.w3.org/TR/trace-context/)
- [OpenTelemetry: Traces](https://opentelemetry.io/docs/concepts/signals/traces/)
- [OpenTelemetry: Sampling](https://opentelemetry.io/docs/concepts/sampling/)
- [OpenTelemetry: Java agent, getting started](https://opentelemetry.io/docs/zero-code/java/agent/getting-started/) and [configuration](https://opentelemetry.io/docs/zero-code/java/agent/configuration/)
- [OpenTelemetry: SDK environment variables](https://opentelemetry.io/docs/languages/sdk-configuration/general/)
- [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/)
- [Spring Boot: Tracing](https://docs.spring.io/spring-boot/reference/actuator/tracing.html) and [Observability, OpenTelemetry](https://docs.spring.io/spring-boot/reference/actuator/observability.html)
- [Spring blog: OpenTelemetry with Spring Boot (Nov 2025)](https://spring.io/blog/2025/11/18/opentelemetry-with-spring-boot/)
- [OpenTelemetry: Spring Boot starter](https://opentelemetry.io/docs/zero-code/java/spring-boot-starter/)
- Endpoint rename: [Spring Boot 3.5 property appendix](https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html) (`management.otlp.tracing.endpoint`) and [Spring Boot 4](https://docs.spring.io/spring-boot/appendix/application-properties/index.html) (`management.opentelemetry.tracing.export.otlp.endpoint`)
- `service.name` taken from `spring.application.name`: [`OpenTelemetryResourceAttributes`](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/opentelemetry/autoconfigure/OpenTelemetryResourceAttributes.html)
::::

## Remember

- [ ] `traceparent` has four fields; the `<trace>-<span>` shorthand breaks traces.
- [ ] Context gets lost at thread pools, brokers, outbox/jobs: carry it.
- [ ] Head sampling is cheap but misses errors; tail needs routing by trace id.
- [ ] Use `parentbased_*` everywhere; set the ratio only at the entry point.
- [ ] Span names are route templates; baggage never holds personal data.
- [ ] From bug report to cause: `traceId` in the response → trace → logs via the MDC.
- [ ] Know that Spring Boot 4 keeps 10% of traces by default and the Java agent 100%; one way of instrumenting per service.
- [ ] Review AI-written tracing config with the checklist in section 5: broken traces, duplicate spans, volume.

Further reading for the AI era: [Observability for LLM calls](/en/posts/observability-cho-llm-call), tracing tokens and cost per LLM call with the OpenTelemetry GenAI conventions.

## Useful phrases for interviews

- "Metrics told us something was wrong; the trace told us where; the logs of that span told us why."
- "Context propagation breaks whenever work hops to another thread or goes through a queue without headers."
- "We use parent-based sampling so every service respects the decision made at the entry point."
- "Tail sampling lets us keep every failing or slow trace while storing only a few percent of the rest."
- "All spans of a trace have to reach the same collector, so we load-balance by trace ID."
- "Span names use the route template; concrete IDs go into attributes to keep cardinality low."
- "We return the trace ID in error responses, so support can hand us the exact trace."
- "We never put personal data in baggage, because it's propagated to every downstream call."
