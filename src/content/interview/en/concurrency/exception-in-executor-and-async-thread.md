---
title: "Where does an exception go when it is thrown in an executor thread or an @Async method?"
level: mid
access: pro
order: 350
subtopic: thread-pools
tier: extended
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
  wrong:
    - "The task runs on a pool thread and `submit()` has already returned. An exception cannot jump to the calling thread."
    - "That is the path of `execute()`. With `submit()` the `FutureTask` catches the exception, so the worker stays alive."
    - "This is a plain JDK `ExecutorService`; Spring is not in between to catch or log anything."
---

## Short answer

The exception doesn't return to the calling thread. `execute()` hands it to the `UncaughtExceptionHandler`, `submit()` stores it in the `Future`, and `@Async void` has its own Spring handler.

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

1. `execute()`: the worker dies, the error goes to `System.err`.
2. `submit()`: the error sits silently in the `Future`.
3. `scheduleAtFixedRate` stops its schedule after an error.

## 1. `submit()` returns before the task throws

A report job never finishes, yet the log has no error line. The code turns out to call `executor.submit(...)`, and nobody calls `get()` on the returned `Future`.

By the time the task throws, the calling thread has moved on, so a `try/catch` around `submit()` catches nothing. The exception only travels up the stack of the thread running the task. Where it stops depends on how you handed the task over:

| How it runs | Where the error goes |
|---|---|
| `execute()` | `UncaughtExceptionHandler`, by default printed to `System.err`, maybe not in your log file |
| `submit()` | stored in the `Future`, rethrown only by `get()` |
| `CompletableFuture` | in the future, needs `exceptionally`/`handle` |
| `@Async void` | `AsyncUncaughtExceptionHandler`, logs at ERROR by default |

## 2. Catch and log the exception inside the task

```java
executor.submit(() -> {
    try { job.run(); }
    catch (Exception e) { log.error("job failed", e); }   // log inside the task
});
```

This works for every row in the table. For `scheduleAtFixedRate` it is a must: a single exception stops all later runs, again with nothing in the log. Spring's `@Scheduled` is different; by default it logs the error and still runs the next time.

## Follow-up questions

- **How do you set a handler for a whole pool?** Use a `ThreadFactory` that sets an `UncaughtExceptionHandler` that logs. It only helps with `execute()`.
- **What about a `CompletableFuture` nobody reads?** The error is lost, so attach `whenComplete` to log it.
- **Trap:** Switch from `execute()` to `submit()` without reading the `Future` and the `UncaughtExceptionHandler` is no longer called. The error vanishes from the log while the task fails as before.
