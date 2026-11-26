---
title: "Why use a thread pool instead of new Thread()? How do Executor, ExecutorService and ThreadPoolExecutor differ?"
level: junior
access: pro
order: 40
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future]
---

## Short answer

Creating an OS thread costs memory (~1 MB stack) and time, and `new Thread()` per task is unbounded, so a traffic spike can take down the JVM. A pool reuses a fixed set of threads and adds a queue and a rejection policy. `Executor` has only `execute(Runnable)`; `ExecutorService` adds `submit`, `invokeAll` and lifecycle management; `ThreadPoolExecutor` is the concrete implementation with core/max size, a queue and a rejection policy.

## Deep dive

**`execute` vs `submit` when a task throws**: with `execute` the exception propagates, the worker thread dies and the `UncaughtExceptionHandler` runs (the pool replaces the thread). `submit` catches the exception and stores it in the `Future`; if nobody calls `get()`, the error disappears silently.

```java
Future<?> f = pool.submit(() -> { throw new IllegalStateException(); });
f.get(); // ExecutionException, getCause() is the IllegalStateException
```

**`shutdown()` vs `shutdownNow()`**: `shutdown` stops accepting new tasks but finishes running and queued ones. `shutdownNow` interrupts running threads and returns the tasks that never started; tasks that ignore interrupts keep running. The standard pattern: `shutdown()` → `awaitTermination(30, SECONDS)` → `shutdownNow()` if still busy. Since Java 19, `ExecutorService` is `AutoCloseable`, so try-with-resources works.

**Do idle pool threads burn CPU?** No: an idle worker is parked in `queue.take()` and uses no CPU, only stack memory. Pools keep core threads to avoid re-creating them when work arrives; use `allowCoreThreadTimeOut(true)` to reclaim them.

In Spring Boot, deploying without graceful shutdown (`server.shutdown=graceful`) and a sensible preStop delay cuts in-flight requests and produces 502s.

## Tips & follow-ups

- Follow-up: "In what order does ThreadPoolExecutor handle tasks?" → below core size it creates a thread; at core size it queues; only when the queue is full does it grow to max; beyond max it rejects.
- Senior signal: name threads via a `ThreadFactory` so thread dumps are readable, and monitor queue size and active count.
- **Common misconception:** `submit` is safer than `execute`. It just hides the error inside the `Future`; forget `get()` and the error is never logged.
