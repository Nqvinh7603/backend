---
title: "How do all log lines of a request share one traceId, even across @Async, and how do you log requests safely?"
level: mid
access: pro
order: 520
subtopic: observability
tags: [logging, tracing, mdc]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, centralized-logging-elk-architecture, logs-metrics-traces-incident-debug, threadlocal-leak-context-propagation]
---

## Short answer

Put **the traceId in the MDC** (Mapped Diagnostic Context, stored per thread) at the start of a request and print it in the log pattern or JSON. **Spring Boot 3** (Actuator + Micrometer Tracing) and **Spring Boot 4** (`spring-boot-starter-opentelemetry`) do it for you: read or create trace context per **W3C `traceparent`**, put `traceId`/`spanId` into the MDC, propagate through `RestClient`, `WebClient`, Kafka. The MDC is bound to a thread, so switching threads requires **copying the context** (`TaskDecorator`).

## 1. How do you carry the MDC across threads?

The MDC is a ThreadLocal, so a task running on an executor thread doesn't see the traceId. You must capture the context at submit time and set it again on the worker thread; details in [How ThreadLocal leaks in a thread pool](/en/interview/concurrency/threadlocal-leak-context-propagation/).

- With Micrometer, attach **`ContextPropagatingTaskDecorator`** to the executor: it copies both the MDC and the tracing context (sample bean in the collapsed section).
- If you write your own `TaskDecorator`, **`MDC.clear()` in `finally`** is crucial: forget it and the next request carries the previous one's traceId.
- Reactor and virtual threads need the matching context propagation too.

## 2. How do you log requests/responses safely?

- Log **metadata**: method, path, status, duration, traceId, userId; **don't log full bodies** by default.
- **Mask sensitive data**: `Authorization`, cookies, passwords, card numbers, national IDs; use an **allowlist** of loggable fields rather than a blocklist.
- Cap body size, sample; a stream body can be read only once → `ContentCachingRequestWrapper`.
- Logs also store **personal data** (GDPR/PCI): they need retention and access control.

## 3. How does a traceId help when a customer reports an error?

- Return the traceId in **a response header** (`traceparent` or `X-Trace-Id`) so support can look it up.
- The traceId **bridges** logs and traces (Jaeger/Tempo): jump from one log line to the whole trace.

## Summary

- traceId into the MDC and the logs; Spring Boot 3/4 do it out of the box.
- The MDC is a ThreadLocal: copy it across threads, clear it in finally.
- Log metadata, allowlist fields, mask sensitive data.
- Return the traceId to clients for error lookup.

## Follow-up questions

- **Kafka consumers?** Trace context travels in record headers; the listener's observation restores it.
- **Why an allowlist over a blocklist?** Newly added sensitive fields won't slip into logs automatically.
- **Trap:** "The MDC propagates to every thread." It's a `ThreadLocal`; you must copy it explicitly.

::::deep[A complete executor bean]
```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(new ContextPropagatingTaskDecorator()); // MDC + tracing context
    return ex;
}
```
For `@Async`, make this the default executor or reference it by name. Verify with a test: call an `@Async` method and assert its logs carry the same traceId as the originating request.
::::
