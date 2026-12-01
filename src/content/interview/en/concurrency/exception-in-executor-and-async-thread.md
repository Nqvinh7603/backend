---
title: "Where does an exception go when it is thrown in an executor thread or an @Async method?"
level: mid
access: pro
order: 340
subtopic: thread-pools
tags: [exceptions, concurrency, spring]
posts: [exception-trong-java]
related: [java-exception-performance-cost, java-checked-vs-unchecked-exceptions, java-race-condition]
quiz:
  question: "`executor.submit(() -> { throw new IllegalStateException(); })`, and nobody calls `get()` on the returned `Future`. Where does the exception go?"
  options:
    - "It is rethrown in the thread that called `submit()`"
    - "It sits silently in the `Future`: no log, nobody knows"
    - "It reaches the `UncaughtExceptionHandler` and the worker dies"
    - "Spring catches it and logs it at ERROR level"
  answer: 1
  why: "`submit()` wraps the task, catches the exception and stores it in the `Future`; only `get()` rethrows it. The `UncaughtExceptionHandler` path belongs to `execute()`, not `submit()`."
---

## Short answer

An exception **never travels back to the calling thread**: it only lives on the stack of the worker that threw it. Where it ends up depends on **how you ran the task**.

```mermaid
flowchart TD
  T["Task throws"] --> X["execute"]
  T --> S["submit"]
  T --> A["@Async void"]
  X --> U["Worker dies<br/>UncaughtExceptionHandler"]
  S --> F["Hidden in Future<br/>seen only on get"]
  A --> H["AsyncUncaughtExceptionHandler"]
```

**3 points to say:**

1. `execute()` **kills the worker** and calls the **`UncaughtExceptionHandler`**: by default it prints to `System.err` and may never reach your logs.
2. `submit()` **hides the error in the `Future`**: if nobody calls `get()`, it is lost; a `CompletableFuture` needs `exceptionally`/`handle` at the end of the chain.
3. `@Async void` needs an **`AsyncUncaughtExceptionHandler`**; a scheduled task must **`try/catch`** itself, or its schedule **stops for good**.

## 1. Why doesn't the error reach the caller?

Each thread has its own **call stack**. An exception can only unwind the stack of the thread that threw it. The calling thread moved on long ago.

## 2. How do `execute()`, `submit()` and `@Async` differ?

| How it runs | Where the error goes | Who sees it |
|---|---|---|
| `execute(Runnable)` | worker dies, `UncaughtExceptionHandler` is called | prints to `System.err` by default, may miss the log |
| `submit()` | `FutureTask` catches every `Throwable` and stores it as the result | only on `get()` (as `ExecutionException`) |
| `CompletableFuture` | travels down the chain | `exceptionally`/`handle`/`whenComplete` |
| `@Async void` | `AsyncUncaughtExceptionHandler` | the handler you configure |
| `@Async` returning a future | stays in the future | whoever calls `get()`/`join()` |

With `submit()` the worker does not die, so the `UncaughtExceptionHandler` is never called: no log, no metric.

## 3. How do you catch it in the right place?

```java
Future<?> f = executor.submit(task);
try { f.get(5, TimeUnit.SECONDS); }
catch (ExecutionException e) { log.error("task failed", e.getCause()); }

CompletableFuture.supplyAsync(this::loadPrice, executor)
    .exceptionally(ex -> { log.error("price failed", ex); return Price.UNKNOWN; });
```

Spring: implement `AsyncConfigurer.getAsyncUncaughtExceptionHandler()` to log `@Async void` failures.

## 4. What other traps are there?

- **Self-invocation** (calling from the same class): `@Async` skips the proxy, runs synchronously, and the error goes straight to the caller.
- **Lost context**: transactions, `SecurityContext` and MDC don't move to the new thread; logs lose the correlation ID without a `TaskDecorator`.
- **`scheduleAtFixedRate`**: if one run throws, **all later runs are silently cancelled**. Always wrap the task body in `try/catch`.

## Follow-up questions

- **How do you avoid missing errors in production?** `Thread.setDefaultUncaughtExceptionHandler` that writes to the logger, plus a failed-task metric to alert on.
- **Are virtual threads different?** No, same rules. Structured concurrency (`StructuredTaskScope`) brings subtask failures back to the parent thread more clearly.
- **How do you make the answer stand out?** A real incident: a sync job stopped and nobody noticed because the error sat in an ignored `Future`.
- **Trap:** "An error in a child thread makes the request fail." It only affects that thread and is easily swallowed.

::::deep[Spring configuration, structured concurrency status]
```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
    @Override public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("Async {} failed", method.getName(), ex);
    }
}
```

Structured concurrency is still a preview in Java 25, 26 and 27 ([JEP 505](https://openjdk.org/jeps/505), [JEP 525](https://openjdk.org/jeps/525), [JEP 533](https://openjdk.org/jeps/533)); it is final in JDK 28 ([JEP 543](https://openjdk.org/jeps/543)).
::::
