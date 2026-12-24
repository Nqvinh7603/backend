---
status: hidden
title: "How do all log lines of a request share one traceId, even across @Async, and how do you log requests safely?"
level: mid
access: pro
order: 720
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
  wrong:
    - "`@Async` does not start a new trace. The log there has an empty traceId, not a different value."
    - "Logback prints the MDC of whichever thread logs, as usual. The executor's thread just has no value in it."
    - "Controller logs do carry the traceId, so it is already in the MDC. The problem is that it is lost on another thread."
---

## Short answer

Put the **traceId into the MDC** (per-thread storage) at the start of a request and print it on every log line. **Spring Boot 3 and 4** do this for you; but on **another thread** you must **copy the context** over.

```mermaid
flowchart TD
  R["Request with traceparent"] --> T["Tracing: reuse or create trace"]
  T --> M["MDC: traceId, spanId"]
  M --> L["Every log line has traceId"]
  M -->|"TaskDecorator copies"| W["Executor thread"]
  T --> H["Return traceId in header"]
```



**3 points to say:**

1. TraceId in the MDC, printed in every log.
2. The MDC is a `ThreadLocal`; copy it across threads.
3. Return the traceId to the client.

## 1. Why does `@Async` lose the traceId?

Like a name badge on one employee's shirt: when work is handed to someone else, they don't get the badge unless you pass it along.

The MDC is a `ThreadLocal`, so a task on an executor thread doesn't see the traceId. Attach a **`ContextPropagatingTaskDecorator`** to the executor: it carries the tracing context, and the tracer refills the traceId in the MDC (your own MDC keys are not copied):

```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(new ContextPropagatingTaskDecorator());
    return ex;
}
```

If you write your own, remember **`MDC.clear()` in `finally`**, or the next request carries the previous traceId. Details in [ThreadLocal leaks in thread pools](https://steelreed.com/en/interview/concurrency/threadlocal-leak-context-propagation/).

## 2. How do you log requests safely?

- Log **general info**: method, path, status, duration, traceId; **don't log full bodies** by default.
- **Mask sensitive data**: `Authorization`, cookies, passwords, card numbers; use **a list of fields allowed** in logs.

## 3. How does the traceId help with a bug report?

Return the traceId in a **response header** so support can look it up, then jump from one log line to the whole trace.

## Follow-up questions

- **Kafka consumers?** Trace context travels in message headers; the listener restores it.
- **Why an allow list over a block list?** Newly added sensitive fields don't leak into logs by default.
- **`CompletableFuture.supplyAsync`?** It runs on the common ForkJoinPool, where no decorator applies: pass a decorated executor.
- **Trap:** "The MDC spreads to every thread." It's a `ThreadLocal`; copy it explicitly.
