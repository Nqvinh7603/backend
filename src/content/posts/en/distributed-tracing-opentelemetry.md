---
title: "Distributed tracing with OpenTelemetry: traces, spans, traceparent and sampling"
description: "How to debug a request that crosses a gateway, booking, payment and Kafka: traces and spans, the W3C traceparent header (with the format corrected), the Java agent, OTLP and the Collector, SigNoz/ClickHouse-style storage, head vs tail sampling with a Collector config that was actually run, and linking logs to traces."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [opentelemetry, distributed-tracing, traceparent, sampling, otel-collector]
---

When the whole system is one Spring Boot app, debugging a slow request means opening the log, following the thread, reading the stack. When a request goes gateway → booking-service → payment-service → Kafka → notification-service, every service writes its own log, the clocks disagree by a few milliseconds, and nothing tells you which payment log line belongs to which booking request. "Why did this request take 3 seconds?" can't be answered from scattered logs.

**Distributed tracing** gives every request an id that travels with it through every service, and records each piece of work (an HTTP call, a DB query, a message send) as a **span** with a start, an end and a parent. Put together they form a tree, drawn as a waterfall chart, and you can see at a glance where the time went.

This post starts from the tracing diagram of the course's homestay project (Spring Boot + the OpenTelemetry Java agent + SigNoz), rewritten and extended from the official OpenTelemetry and W3C docs: the concepts, the correct `traceparent` format, the agent → Collector → backend architecture, sampling, and linking logs to traces.

Related: [Reverse proxying with Nginx](/en/posts/reverse-proxy-nginx-routing) (passing a request id through the proxy), [Error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot) (returning a `traceId` in error responses).

## 1. Three signals and where traces fit

OpenTelemetry (OTel) covers three kinds of signals:

| Signal | Answers | Example |
| --- | --- | --- |
| Metrics | Is the system healthy, what's the trend? | p99 latency, errors per second |
| Logs | What happened at this particular point? | "payment declined, code=51" |
| Traces | Where did this request go, where was it slow? | the span tree of one request |

The usual flow: a metric tells you something's wrong (p99 is up) → a trace shows which request, which service and which span is slow → the logs of that exact span give you the details. They're only useful when they're connected, and the trace id is what connects them.

## 2. Traces and spans

A **trace** is a request's whole journey, identified by a 16-byte `trace_id`. A **span** is one piece of work within it, with:

- a `span_id` (8 bytes) and a `parent_span_id` (the root span has no parent);
- a name, a start time and an end time;
- **attributes**: key-value pairs describing the work (`http.request.method`, `http.route`, `db.system`);
- **events**: timestamped points inside the span (an exception, for example);
- **links**: references to causally related spans in other traces (common with batch consumers, where one span processes messages from many traces);
- a **status**: `Unset`, `Ok` or `Error`;
- a **span kind**: `Server` (handles a synchronous request), `Client` (makes a synchronous call), `Producer` (hands off work to be done later), `Consumer` (processes that work), `Internal` (in-process work, the default).

The course diagram, redrawn: a request enters Service 1, the agent creates a context (trace `t1`, span `s1`, no parent), calls Service 2 with a header, Service 2 creates a child span `s2` whose parent is `s1`, both agents export spans to the Collector, the Collector writes them to storage, and a UI queries them.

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

In the UI a trace shows up as a waterfall:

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

One look tells you: 610 of the 790 ms are in payment, and nearly all of that is waiting on the external payment gateway.

:::pitfall[Span names need low cardinality: use the route template, not the real URL]{level=mid}
Span names like `GET /bookings/123` and `GET /bookings/124` produce millions of distinct names: the backend can't group them to compute p99 per endpoint, index memory balloons, and storage costs climb. Use the template as the name: `GET /bookings/{id}` (the Spring MVC instrumentation takes `http.route` from the mapping for you). Put concrete values such as the order id in attributes. The same rule applies to metric labels: no user ids, order ids or full URLs.
:::

## 3. Context propagation and the `traceparent` header

For Service 2 to know whose child its span is, Service 1 has to send the context along. The common standard is **W3C Trace Context**, made of two headers, `traceparent` and `tracestate`.

The course diagram writes `traceparent: <trace_id>-<span_id>`. That's a simplification; the real format has four lowercase hex fields:

```text
traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
             │  │                                │                └ trace-flags (01 = sampled)
             │  │                                └ parent-id: 16 hex (8 bytes), the caller's span id
             │  └ trace-id: 32 hex (16 bytes)
             └ version: 00
```

- An all-zero `trace-id` or `parent-id` is invalid; the receiver must ignore the header and start a new trace.
- The lowest bit of `trace-flags` is the **sampled** flag: the caller may have recorded this trace. The receiver uses it to decide whether to record too (the `parentbased` samplers).
- `tracestate` carries vendor-specific data as comma-separated `key=value` pairs, up to 32 of them.
- OTel also has a `baggage` header for application key-value pairs (say `tenant=acme`) that travel through every service.

:::pitfall[A `traceparent` with only the trace id and span id is malformed and gets ignored]{level=mid}
A valid header has four parts, `version-traceid-parentid-flags`, for example `00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01`, all lowercase. If hand-written code sends `traceparent: <trace>-<span>` (as in the simplified diagram) or uppercase hex, a standards-compliant receiver treats the header as invalid and starts a new trace, so the trace silently splits in two. Use OTel's propagator instead of concatenating strings yourself.
:::

To make the structure concrete, here's a hand-rolled version in plain Java 21 (for learning only; real code uses OTel's `W3CTraceContextPropagator`). I ran it on JDK 21:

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

### Where context gets lost

Inside a process, the context lives in a `ThreadLocal` (OTel's `Context.current()`). It's lost wherever work jumps to another thread or leaves the process without someone carrying it:

- `ExecutorService`, `CompletableFuture.supplyAsync`, `@Async`: the Java agent wraps common executors for you; without it, use `Context.current().wrap(runnable)` or `Context.taskWrapping(executor)`.
- Message brokers: the context has to go into the message headers. The agent does this for the Kafka client, RabbitMQ and JMS. With Kafka, the consumer span's parent is the producer span, so one trace covers the asynchronous part too.
- Scheduled jobs and batches reading from an outbox table: there's no incoming request, so each run is a new trace; to connect it with the original request, store the `traceparent` in the outbox row and use a **span link** when processing it.

:::pitfall[`baggage` is sent to every downstream service, third parties included]{level=senior}
Baggage is an ordinary HTTP header, and the propagator adds it to every outgoing request, including calls to partner APIs and payment gateways. Putting an email, a phone number or a token in baggage leaks personal data out of your system, and it makes every request heavier. Keep only short, non-sensitive values (tenant id, A/B experiment name), and consider stripping `baggage` and `traceparent` on calls that leave your system.
:::

## 4. OpenTelemetry architecture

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

- **API**: the interfaces for creating spans and reading context. Libraries depend on the API only, never on the SDK.
- **SDK**: the implementation: sampler, span processor (usually `BatchSpanProcessor`), exporter.
- **Instrumentation**: code that creates spans for existing libraries. The Java agent (zero-code) injects bytecode at class-load time for hundreds of libraries: Spring MVC/WebFlux, JDBC, Hibernate, Kafka, RestTemplate/WebClient, gRPC, Redis clients.
- **OTLP**: the wire protocol, over gRPC (port 4317) or HTTP/protobuf (port 4318).
- **Collector**: a separate process that receives, processes and forwards telemetry. A pipeline is receivers (OTLP, Jaeger, Prometheus), processors (memory limiter, batch, sampling, removing sensitive attributes) and exporters (to one or more backends).
- **Backend**: SigNoz (stores in ClickHouse, a column store that suits wide, write-heavy span data read by time range), Jaeger, Grafana Tempo, or a paid service.

### Attaching the Java agent

The course's approach: download `opentelemetry-javaagent.jar` and configure it through environment variables so the start command doesn't change:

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

A few points from the docs:

- Since 2.0, the Java agent exports OTLP over **`http/protobuf`** by default (port 4318); before that it was `grpc` (4317). The course README sets `grpc` with endpoint `:4317`: still correct, as long as protocol and port match.
- Traces, metrics and logs all default to the `otlp` exporter; the default propagators are `tracecontext,baggage`.
- The default sampler is `parentbased_always_on`: it records 100% of traces, which is fine in development and far too expensive for a busy production system (section 5).
- A Collector isn't required: the SDK can send straight to a backend. The OTel docs still recommend running a Collector next to your services so they can offload data quickly and leave retries, batching and filtering of sensitive data to it.

:::tradeoff[The Java agent, the OTel Spring Boot starter, or Micrometer Tracing]{level=senior}
- **The Java agent** (zero-code): no code changes, the widest library coverage, upgraded independently of the app. Downsides: slower startup (seconds, which matters for serverless), bytecode instrumentation is hard to debug, no GraalVM native image.
- **The OpenTelemetry Spring Boot starter**: a build dependency configured through `application.yml`, works with native images. Downsides: covers fewer libraries than the agent, and its version is tied to the app.
- **Micrometer Tracing** (Spring Boot 3's default via Actuator, bridging to OTel or Brave): aligned with Micrometer metrics and Spring's Observation API, exemplars included. Downside: coverage depends on whether each library supports Observation.
- Pick one. Running the agent together with the starter (or with the Micrometer bridge) easily produces duplicate spans and two trace ids for one request.
:::

### Your own spans

The agent already creates spans for HTTP and the DB. Add spans yourself for important business steps inside. The code below uses the OTel API (it needs `opentelemetry-api` and `opentelemetry-instrumentation-annotations`; I didn't run this one because it needs a whole application plus the agent):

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

## 5. Sampling: how much to keep

A quick estimate: 2,000 requests per second, 20 spans per request on average, roughly 1 KB per span after compression. That's 40,000 spans per second, 40 MB/s, about **3.5 TB a day**. Keeping everything costs more in storage and network than the system being observed. Most traces look alike (fast, successful), so you sample.

**Head sampling** decides when the trace starts, at the first service, based on the trace id. `traceidratio` at 0.1 keeps 10% of traces. The sampled flag travels in `traceparent`, so downstream services using `parentbased_*` follow the root's decision and traces don't have holes. Pros: cheap, simple, stateless. Cons: it decides before knowing whether the request will fail or be slow, so 90% of failing traces are dropped too.

**Tail sampling** decides after seeing (most of) the trace, in the Collector. Keep every trace with an error, every trace slower than 2 seconds, every payment trace, and 5% of the rest. Pros: you keep the traces worth looking at. Cons: the Collector must hold spans in memory until the trace is done (`decision_wait`), it's stateful, and **all spans of a trace must reach the same Collector instance**.

I checked the Collector config below with `otelcol-contrib validate` (version 0.114.0) and ran it: I sent four traces (one error, one slow at 3 seconds, one from payment-service, one fast and successful), and the Collector exported only the first three.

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
During my test I mounted the file at `/etc/otelcol/config.yaml`, and the Collector ran and accepted data, but tail sampling "did nothing": every trace was exported. It was actually running the default config bundled with the image (Jaeger and Zipkin receivers, no sampling), because the contrib image reads `/etc/otelcol-contrib/config.yaml`. Always check the startup log to confirm the pipeline has the processors you declared, or pass `--config` explicitly.
:::

:::tradeoff[Head sampling vs tail sampling]{level=senior}
- **Head** (`parentbased_traceidratio` in the SDK): almost free, and the decision travels with the sampled flag, so traces are always complete. But it's blind to outcomes: at 10%, 90% of failing traces are lost, and rare errors may never be recorded.
- **Tail** (the `tail_sampling` processor in the Collector): keeps errors, slow requests and important endpoints. The cost: every span still has to be sent to the Collector (network and CPU in the service), the Collector needs memory for `num_traces` × spans per trace during `decision_wait`, and you need two Collector tiers with a `loadbalancing` exporter routing by trace id so all spans of a trace land on one instance.
- They're often combined: generous head sampling (say 50%) to protect the pipeline, then tail sampling in the Collector to pick what matters. Below a few hundred requests per second, keeping 100% with short retention is cheaper than operating tail sampling.
:::

:::pitfall[Per-service sampling ratios leave holes in traces]{level=senior}
If service A uses `traceidratio` at 10% and service B uses `traceidratio` at 50% without `parentbased`, each decides independently: a trace A keeps may be dropped by B and vice versa, so the UI shows a parent without its children, or orphan spans. Use `parentbased_*` everywhere so the root's decision (carried in the sampled flag of `traceparent`) is respected all the way down, and set the ratio only at the entry point (the gateway or the first service).
:::

## 6. Linking logs to traces

A trace tells you which span is slow; the details live in the logs. The Java agent puts `trace_id`, `span_id` and `trace_flags` into the Logback and Log4j MDC, so you only need to print them:

```xml
<!-- logback-spring.xml -->
<pattern>%d{ISO8601} %-5level [%X{trace_id},%X{span_id}] %logger{36} - %msg%n</pattern>
```

Better still, log JSON (Spring Boot 3.4 has built-in structured logging: `logging.structured.format.console=ecs` or `logstash`) and ship it over OTLP or a log agent, so from a span in the UI you can jump to exactly its log lines.

Two more places where the trace id earns its keep:

- **Error responses**: return the `traceId` in the error body (ProblemDetail) so users or the support team can send it back and engineers can open the trace directly. See [Error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot).
- **Exemplars**: histogram metrics (latency, say) carry the trace ids of a few samples; click the spike on the p99 chart and you land on a real trace.

:::til[Spans are exported in batches, and dropped when the queue is full]{level=senior}
The SDK doesn't send each span as it ends; it hands it to the `BatchSpanProcessor`: a queue of 2,048 spans by default, exported in batches of 512 or every 5 seconds. When the Collector is slow or down, the queue fills and new spans are **silently dropped** so the application isn't slowed down. Watch the SDK's dropped-span metric, and let the SDK flush on shutdown (the agent does it with a shutdown hook; with a hand-configured SDK, call `close()`), or the last spans, often the very spans of the request that was failing during shutdown, are lost.
:::

## 7. Running it in production

- **Clock skew**: spans from two machines use two clocks. A few milliseconds of skew makes a child span look like it started before its parent. Run NTP/chrony; when reading a waterfall, trust each span's duration more than the relative position of spans from different machines.
- **Sensitive data**: instrumentation can record SQL (parameters are sanitised by default), URLs with tokens in the query string, headers. Filter in the Collector with the `attributes`/`redaction` processors before data leaves your infrastructure.
- **Cost in the service**: the agent adds a few percent of CPU and some tens of MB of heap; measure before and after. Disable instrumentations you don't need (`OTEL_INSTRUMENTATION_<NAME>_ENABLED=false`) if a library produces lots of tiny spans.
- **Retention**: traces are valuable for days to a few weeks; set a TTL on the ClickHouse tables instead of keeping them forever.

## Exercises

### Exercise 1: Read and produce a traceparent

Task: the gateway receives `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01` and calls booking-service. (a) What are the trace id and the caller's span id, and is it sampled? (b) What header does the gateway send to booking-service? (c) What if the incoming header is `00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01`?

Solution: (a) Trace id `4bf92f3577b34da6a3ce929d0e0e4736`, parent span id `00f067aa0ba902b7`, flags `01`, so it's sampled. (b) The gateway creates its own span with a new span id, say `53995c3f42cd8ad8`, and sends `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`: same trace id, and the parent-id is **the gateway's** span id, not `00f067aa0ba902b7`. (c) An all-zero parent-id is invalid, so the gateway ignores the header and starts a new trace with a new trace id; if you see this often, some client or proxy upstream is generating broken headers.

### Exercise 2: A sampling policy for a booking system

Task: the system peaks at 3,000 requests per second, the budget is about 300 GB of traces per day, traces average 15 spans at 1 KB each. Requirements: never lose a failing trace, be able to see slow requests, keep payment flows complete. Design the sampling.

Solution: keeping everything takes 3,000 × 15 × 1 KB = 45 MB/s, about 3.9 TB/day at peak, more than ten times the budget. Use tail sampling in the Collector as in section 5: keep 100% of traces with errors, 100% over 2 seconds, 100% touching `payment-service`, and 5% of the rest. If errors and slow requests make up about 2% and payments about 3%, you keep roughly 5% + 0.95 × 5% ≈ 10%, about 380 GB/day if the whole day ran at peak; the daily average is lower, so it fits. Deployment: tier 1 is a Collector agent (sidecar or DaemonSet) with a `loadbalancing` exporter keyed on `traceID`, tier 2 is a pool of Collectors running `tail_sampling`. The SDK stays at `parentbased_always_on` so every span reaches the Collector. Watch the `otelcol_processor_tail_sampling_*` metrics and Collector memory; if it gets overloaded, add 50% head sampling at the gateway.

### Exercise 3: The trace breaks at Kafka

Task: in SigNoz, the `POST /bookings` trace stops at the `send booking-created` span; notification-service's processing of the message shows up as a separate trace. List the possible causes and how to check each.

Solution: (1) notification-service doesn't run the agent, or Kafka instrumentation is disabled: check the agent's startup log. (2) The message has no `traceparent` header: look with `kafka-console-consumer --property print.headers=true`. A common cause is that the producer sits behind custom code (an outbox relay reading from the DB and sending, for example), so the original request's context is gone; fix it by storing `traceparent` in the outbox row and setting it on the header when sending. (3) The consumer processes batches: one span handles messages from many traces, so the instrumentation uses span links instead of a parent-child relation; in the UI you follow the link to reach the original trace.

## Interview questions

### Junior

:::interview[What's the difference between a trace and a span?]{level=junior}
A trace is a request's whole journey through the system, with one trace id. A span is one piece of work in that trace (an HTTP call, a query, a message send) with a start, an end, attributes and a parent span. Spans sharing a trace id form a tree that shows where the time went.
:::

:::interview[What are logs, metrics and traces each for?]{level=junior}
Metrics show whether the system is healthy and how it's trending (p99, error rate), and they're cheap to keep for a long time. Traces show where one particular request went and where it was slow. Logs give the details at one point. You typically go from a metric alert to a trace to narrow things down, then to the logs of that span; the trace id ties the three together.
:::

### Mid

:::interview[How is context passed between services?]{level=mid}
Through headers defined by W3C Trace Context: `traceparent` in the form `version-traceid-parentid-flags`, e.g. `00-<32 hex>-<16 hex>-01`, plus `tracestate` for vendor data. The caller puts its own span id in parent-id, and the receiver creates a child span with the same trace id. With message brokers, the context goes in the message headers. Within a process it lives in a ThreadLocal, so it has to be carried along when work moves to another thread.
:::

:::interview[What does the OpenTelemetry Java agent do?]{level=mid}
It's a javaagent that injects bytecode at class-load time to create spans for common libraries (Spring MVC, JDBC, Kafka, HTTP clients), propagates context through headers and executors, puts the trace id into the logging MDC, and exports traces, metrics and logs over OTLP. No code changes; it's configured with `OTEL_*` environment variables. The price is slower startup and no native-image support.
:::

:::interview[Why run an OTel Collector instead of exporting straight to the backend?]{level=mid}
Services only have to push data quickly to a nearby Collector; the Collector handles batching, retries, memory limits, scrubbing sensitive data, tail sampling and sending to one or several backends. Switching backends doesn't require redeploying services. For small systems or development, exporting directly is fine.
:::

:::interview[A child span starts before its parent in the waterfall. Why?]{level=mid}
The two spans were recorded on two machines with two clocks, and the clocks are skewed. Each span's duration is still right because it's measured on one machine, but their relative positions are off by the skew. Run NTP/chrony everywhere and don't draw conclusions from a few milliseconds of offset between services.
:::

### Senior

:::interview[How do head and tail sampling differ, and which do you pick?]{level=senior}
Head sampling decides at the start of the trace based on the trace id; it's cheap, the decision travels with the sampled flag so traces stay complete, but it can't know whether the request will fail or be slow. Tail sampling decides in the Collector after seeing the trace; it keeps errors and slow requests, but every span must be sent to the Collector, the Collector is stateful, needs memory, and requires routing by trace id so all spans of a trace reach the same instance. At low volume I keep 100% with short retention; at high volume I use tail sampling to keep errors, slow and critical flows and a small share of the rest, with head sampling in front for protection if needed.
:::

:::interview[How do you keep a trace intact across Kafka and an outbox?]{level=senior}
The producer puts `traceparent` in the message headers (the agent does this for the Kafka client), and the consumer reads it and creates a child span or a span link. With an outbox, the original request only writes to the DB and a relay sends the message later on another thread without the context, so you store `traceparent` in the outbox row and the relay sets it back on the header. Batch consumers use span links because one span can't have several parents.
:::

:::interview[Where does tracing cost you performance or money, and how do you control it?]{level=senior}
In the service: CPU and heap for instrumentation, agent startup time, the export queue. In the network and storage: spans times requests. Controls: measure before and after enabling, disable instrumentations that produce tiny spans, sample, use templated span names to avoid cardinality explosions, set TTLs in storage, and monitor dropped spans. Export is asynchronous and batched, so a dead Collector doesn't slow requests down; the trade-off is that spans get lost.
:::

:::interview[A user reports a failed request. How do you get from the report to the cause?]{level=senior}
The error response includes a `traceId` (ProblemDetail), and the user or support sends it to us. I open the trace and look for the span with Error status and the spans taking the time, then open that span's logs via the `trace_id` in the MDC. If the trace wasn't kept because of sampling, that's why the tail-sampling policy must always keep failing traces; and even without a trace, the trace id still filters logs across every service, because logs carry it whether or not the span was sampled.
:::

## Useful phrases for interviews

- "Metrics told us something was wrong; the trace told us where; the logs of that span told us why."
- "Context propagation breaks whenever work hops to another thread or goes through a queue without headers."
- "We use parent-based sampling so every service respects the decision made at the entry point."
- "Tail sampling lets us keep every failing or slow trace while storing only a few percent of the rest."
- "All spans of a trace have to reach the same collector, so we load-balance by trace ID."
- "Span names use the route template; concrete IDs go into attributes to keep cardinality low."
- "We return the trace ID in error responses, so support can hand us the exact trace."
- "We never put personal data in baggage, because it's propagated to every downstream call."

## References

- [W3C Trace Context](https://www.w3.org/TR/trace-context/)
- [OpenTelemetry: Traces](https://opentelemetry.io/docs/concepts/signals/traces/)
- [OpenTelemetry: Sampling](https://opentelemetry.io/docs/concepts/sampling/)
- [OpenTelemetry: Java agent, getting started](https://opentelemetry.io/docs/zero-code/java/agent/getting-started/) and [configuration](https://opentelemetry.io/docs/zero-code/java/agent/configuration/)
- [OpenTelemetry: SDK environment variables](https://opentelemetry.io/docs/languages/sdk-configuration/general/)
- [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/)

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
