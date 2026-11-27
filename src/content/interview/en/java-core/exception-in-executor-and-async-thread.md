---
title: "Where does an exception go when it is thrown in an executor thread or an @Async method?"
level: senior
access: pro
order: 320
tags: [exceptions, concurrency, spring]
posts: [exception-trong-java]
related: [java-exception-performance-cost, java-checked-vs-unchecked-exceptions, java-race-condition]
---

## Short answer

It does not propagate to the calling thread. With `execute(Runnable)`, the exception kills the worker thread and reaches the `UncaughtExceptionHandler` (by default printed to `System.err`, possibly never reaching your logs). With `submit()`, it is wrapped in the `Future` and only surfaces when someone calls `get()` (as an `ExecutionException`); if nobody calls `get()`, it vanishes silently. For a `void` `@Async` method, Spring hands it to the `AsyncUncaughtExceptionHandler`; if it returns a `CompletableFuture`, the error lives in the future.

## Deep dive

```java
executor.submit(() -> { throw new IllegalStateException("boom"); }); // swallowed unless get()

Future<?> f = executor.submit(task);
try { f.get(5, TimeUnit.SECONDS); }
catch (ExecutionException e) { log.error("task failed", e.getCause()); }

CompletableFuture.supplyAsync(this::loadPrice, executor)
    .exceptionally(ex -> { log.error("price failed", ex); return Price.UNKNOWN; });
```

Why: each thread has its own call stack, and an exception can only unwind the stack of the thread that threw it. The `FutureTask` created by `submit()` catches every `Throwable` in `run()` and stores it as the result, so the worker thread survives and the `UncaughtExceptionHandler` is never invoked. With `submit()`, ignoring the `Future` means the failure leaves no trace at all: no log, no metric. With `CompletableFuture` the error travels down the chain; you need `exceptionally`, `handle` or `whenComplete` at the end, or the error is forgotten too.

Spring configuration:

```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
    @Override public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("Async {} failed", method.getName(), ex);
    }
}
```

Other traps:
- Calling an `@Async` method from the same class (self-invocation) bypasses the proxy, so it runs synchronously and the exception goes back to the caller.
- Transactions and `SecurityContext`/MDC don't carry over to the new thread; task logs lose the correlation ID unless you use a `TaskDecorator`.
- `ScheduledExecutorService.scheduleAtFixedRate`: if one run throws, all subsequent runs are silently cancelled. Always wrap the task body in `try/catch`.

## Tips & follow-ups

- Senior angle: set `Thread.setDefaultUncaughtExceptionHandler` to write to the logger, and add a metric counting failed tasks for alerting.
- Virtual threads (Java 21) follow the same rules; structured concurrency (`StructuredTaskScope`, still a preview API in Java 25, 26 and 27: [JEP 505](https://openjdk.org/jeps/505), [JEP 525](https://openjdk.org/jeps/525), [JEP 533](https://openjdk.org/jeps/533); final in JDK 28, [JEP 543](https://openjdk.org/jeps/543)) brings subtask failures back to the parent thread more explicitly.
- Describing a real incident (a sync job that stopped and nobody noticed) scores higher than theory.
- **Common misconception:** "An exception in a child thread fails the request/application." It only affects that thread and is easily swallowed.
