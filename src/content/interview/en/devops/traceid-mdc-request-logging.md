---
title: "How do all log lines of a request share one traceId, even across @Async, and how do you log requests safely?"
level: mid
access: pro
order: 160
tags: [logging, tracing, mdc]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, centralized-logging-elk-architecture, logs-metrics-traces-incident-debug]
---

## Short answer

Put the traceId into the MDC (Mapped Diagnostic Context, stored per thread) at the start of the request and print it in the log pattern or JSON. Spring Boot 3 (Actuator + Micrometer Tracing) and Spring Boot 4 (`spring-boot-starter-opentelemetry`) do this for you: it reads or creates a trace context per the W3C `traceparent` standard, puts `traceId`/`spanId` into the MDC and propagates them through `RestClient`, `WebClient` and Kafka. Because the MDC is thread-bound, hopping threads (`@Async`, executors) needs a `TaskDecorator` or context propagation to copy it.

## Deep dive

### Crossing thread boundaries

```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(runnable -> {
        Map<String, String> ctx = MDC.getCopyOfContextMap();
        return () -> {
            if (ctx != null) MDC.setContextMap(ctx);
            try { runnable.run(); } finally { MDC.clear(); }
        };
    });
    return ex;
}
```

With Micrometer, `ContextPropagatingTaskDecorator` does this for the tracing context too. The `MDC.clear()` in `finally` matters: pools reuse threads, and forgetting it makes the next request carry the previous request's traceId. Reactor and virtual threads need the matching context propagation as well.

### Logging requests/responses safely

- Log metadata (method, path, status, duration, traceId, userId), not full bodies by default.
- Mask sensitive data: the `Authorization` header, cookies, passwords, card numbers, national IDs; use an allowlist of loggable fields rather than a blocklist.
- Cap body size and sample; a request body stream can only be read once, so use `ContentCachingRequestWrapper`.
- Mind GDPR/PCI: logs store personal data too and need retention rules and access control.

## Tips & follow-ups

- Return the traceId in a response header (`traceparent` or `X-Trace-Id`) so support can look up customer-reported errors.
- Follow-up: "What about Kafka consumers?" — the trace context travels in record headers and the listener observation restores it.
- Strong signal: the traceId bridges logs and traces (Jaeger/Tempo), letting you jump from a log line to the whole trace.
- **Common misconception:** the MDC flows to every thread automatically; it is a `ThreadLocal` and must be copied explicitly.
