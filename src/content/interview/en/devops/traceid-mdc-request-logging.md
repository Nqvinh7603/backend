---
title: "How do all log lines of a request share one traceId, even across @Async, and how do you log requests safely?"
level: mid
access: pro
order: 520
subtopic: observability
tags: [logging, tracing, mdc]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, centralized-logging-elk-architecture, logs-metrics-traces-incident-debug, threadlocal-leak-context-propagation]
quiz:
  question: "Logs inside an `@Async` method lose the traceId, while logs in the controller have it. Why?"
  options:
    - "MDC is per thread (`ThreadLocal`) and does not move to the executor's thread"
    - "`@Async` starts a new trace, so the traceId changes to another value"
    - "Logback does not print MDC for logs written from async methods"
    - "The traceId only lives in the HTTP header and cannot go into logs"
  answer: 0
  why: "MDC is a `ThreadLocal`, so the context must be copied to the other thread, for example with `ContextPropagatingTaskDecorator`. Logback prints MDC fine; the new thread simply does not have the value."
---

## Short answer

Put the **traceId into the MDC** (stored per thread) at the start of a request and print it on every log line. **Spring Boot 3** (Micrometer Tracing) and **Spring Boot 4** (`spring-boot-starter-opentelemetry`) do this out of the box using **W3C `traceparent`**; crossing to another thread requires **copying the context**.

```mermaid
flowchart TD
  R["Request with traceparent"] --> T["Tracing: reuse or create trace"]
  T --> M["MDC: traceId, spanId"]
  M --> L["Every log line has traceId"]
  M -->|"TaskDecorator copies"| W["Executor thread"]
  T --> H["Return traceId in header"]
```

**3 points to say:**

1. traceId goes into the **MDC** and the log pattern/JSON; Spring Boot 3/4 **do it for you** and propagate through `RestClient`, `WebClient`, Kafka.
2. The MDC is a **`ThreadLocal`**: use **`ContextPropagatingTaskDecorator`**, or if you write your own, **`MDC.clear()` in `finally`**.
3. Log **metadata**, allowlist fields, mask sensitive data; **return the traceId to the client** so support can look it up.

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
