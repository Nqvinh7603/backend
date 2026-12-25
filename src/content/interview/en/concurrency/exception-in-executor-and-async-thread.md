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

An exception **doesn't travel back to the calling thread**: it stays in the thread running the task. Where it goes depends on **how you ran the task**.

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

1. `execute()`: the thread dies, the error goes to `System.err`.
2. `submit()`: the error sits silently in the `Future`.
3. A scheduled task that throws stops its schedule.

## 1. Why doesn't the error reach the caller?

Like handing a parcel to a courier: if the courier drops it, the problem happens with the courier, and you only find out if you ask or they report back.

## 2. How do the ways of running differ?

| How it runs | Where the error goes |
|---|---|
| `execute()` | `UncaughtExceptionHandler`, by default printed to `System.err`, maybe not in your logs |
| `submit()` | stored in the `Future`, rethrown only by `get()` |
| `CompletableFuture` | in the future, needs `exceptionally`/`handle` |
| `@Async void` | `AsyncUncaughtExceptionHandler` |

## 3. How do you catch it in the right place?

```java
executor.submit(() -> {
    try { job.run(); }
    catch (Exception e) { log.error("job failed", e); }   // log inside the task
});
```

Always wrap scheduled tasks (`scheduleAtFixedRate`) in `try/catch`, or one failure stops all later runs.

## Follow-up questions

- **Setting a handler for a pool?** Use a `ThreadFactory` that sets an `UncaughtExceptionHandler` that logs.
- **A `CompletableFuture` nobody reads?** The error is lost; attach `whenComplete` to log it.
- **Trap:** "A `submit()` error reaches the `UncaughtExceptionHandler`." That's the `execute()` path; `submit()` hides it in the `Future`.
