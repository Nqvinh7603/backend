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

At the start of a request, put the traceId into the MDC (per-thread storage) so every log line prints it. Spring Boot does this for you once Micrometer Tracing is on the classpath.

```mermaid
flowchart TD
  R["Request with traceparent"] --> T["Tracing: reuse or create trace"]
  T --> M["MDC: traceId, spanId"]
  M --> L["Every log line has traceId"]
  M -->|"TaskDecorator copies"| W["Executor thread"]
  T --> H["Return traceId in header"]
```

**3 points to say:**

1. TraceId in the MDC.
2. The MDC is a `ThreadLocal`; copy it across threads.
3. Return the traceId to the client.

## 1. The controller log has a traceId, the `@Async` log has none

The controller logs "order received" with a traceId, then calls an `@Async` method to send the email. The "email failed" line has no traceId, so filtering by request never finds it.

The MDC is a `ThreadLocal`, and `@Async` runs on another thread from the executor, where the MDC is empty. Attach a `ContextPropagatingTaskDecorator` so the tracing context travels with the task and the tracer fills the traceId back in:

```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(new ContextPropagatingTaskDecorator());
    return ex;
}
```

MDC keys you set yourself, such as `userId`, are not copied. If you write your own decorator, call `MDC.clear()` in `finally`, or the next task prints the previous one's traceId. More in [ThreadLocal leaks in thread pools](https://steelreed.com/en/interview/concurrency/threadlocal-leak-context-propagation/).

## 2. What to log about a request

Method, path, status, duration and traceId are enough for most debugging. Leave bodies out by default, because they may carry passwords or card numbers. The same goes for headers: mask `Authorization` and cookies.

When you do need a few body fields, keep a list of the ones allowed. If someone later adds a sensitive field, it won't slip into the logs by itself.

## 3. The customer sends a code with the bug report

Return the traceId in a response header and let the client show it on the error screen. Support pastes that code into log search, lands on the right request, and can open the whole trace from there.

## Follow-up questions

- **What about Kafka consumers?** Trace context travels in message headers, and the listener restores it.
- **What about `CompletableFuture.supplyAsync`?** It runs on the common ForkJoinPool, which has no decorator. Pass in an executor that has one.
- **Trap:** Test one request, see traceIds in the log and call it done, and you miss the lines written on other threads, like the failed email above.
