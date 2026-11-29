---
title: "Why use a thread pool instead of new Thread()? How do Executor, ExecutorService and ThreadPoolExecutor differ?"
level: junior
access: pro
order: 310
subtopic: thread-pools
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future]
---

## Short answer

Creating an OS thread **costs memory (~1 MB of stack) and time**, and `new Thread()` per task is **unbounded**: rising load can take the JVM down. **A thread pool reuses a set of threads**, with a queue and a rejection policy. **`Executor`** only has `execute(Runnable)`; **`ExecutorService`** adds `submit`, `invokeAll` and lifecycle management; **`ThreadPoolExecutor`** is the concrete implementation with core/max size, a queue and a rejection policy.

## 1. How do the three types differ?

| Type | Provides |
|---|---|
| `Executor` | `execute(Runnable)` |
| `ExecutorService` | + `submit`, `invokeAll`, `shutdown`, `awaitTermination` |
| `ThreadPoolExecutor` | the implementation: core size, max size, queue, `RejectedExecutionHandler` |

## 2. In what order does `ThreadPoolExecutor` take tasks?

1. Below **core** threads: create a new thread.
2. At core: put it in the **queue**.
3. Queue full: add threads up to **max**.
4. Beyond max: **reject**.

## 3. How do `execute` and `submit` handle exceptions?

- **`execute`**: the exception propagates, the worker dies and reaches the `UncaughtExceptionHandler` (the pool replaces the thread).
- **`submit`**: catches the exception and **stores it in the `Future`**; if nobody calls `get()`, the error silently disappears.

```java
Future<?> f = pool.submit(() -> { throw new IllegalStateException(); });
f.get();   // ExecutionException, getCause() is the IllegalStateException
```

## 4. How do you shut a pool down properly?

| Method | New tasks | Running / queued tasks |
|---|---|---|
| `shutdown()` | rejected | run to completion |
| `shutdownNow()` | rejected | interrupts running tasks, returns the unstarted ones |

The standard pattern: `shutdown()` → `awaitTermination(30, SECONDS)` → if not done, `shutdownNow()`. Tasks that ignore interrupts keep running. Java 19+: `ExecutorService` is `AutoCloseable`, usable with try-with-resources.

## Summary

- A pool = reused threads + a queue + limits.
- Order: core → queue → max → reject.
- `submit` hides errors in the `Future`; remember `get()` or logging.
- Shutdown: `shutdown` → `awaitTermination` → `shutdownNow`.

## Follow-up questions

- **Do idle threads use CPU?** No: they're parked in `queue.take()` and only cost stack memory. To reclaim core threads, use `allowCoreThreadTimeOut(true)`.
- **502s during Spring Boot deploys?** Without graceful shutdown (`server.shutdown=graceful`) and a sensible preStop, in-flight requests get cut off.
- **How do you make pools easy to operate?** Name threads through a `ThreadFactory` for readable thread dumps; measure queue size and active count.
- **Trap:** "`submit` is safer than `execute`." It just hides the error in the `Future`; forget `get()` and the error log is gone.
