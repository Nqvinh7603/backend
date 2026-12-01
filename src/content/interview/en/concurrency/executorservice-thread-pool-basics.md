---
title: "Why use a thread pool instead of new Thread()? How do Executor, ExecutorService and ThreadPoolExecutor differ?"
level: junior
access: pro
order: 310
subtopic: thread-pools
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future, exception-in-executor-and-async-thread]
quiz:
  question: "A `ThreadPoolExecutor` has core=2, max=10 and a bounded queue of 100. Both core threads are busy and a third task arrives. What happens?"
  options:
    - "A third thread starts right away, since max=10 is not reached"
    - "The task is rejected because all core threads are busy"
    - "The task goes to the queue; extra threads start only when it is full"
    - "The thread that called `execute()` runs the task itself"
  answer: 2
  why: "The order is core → queue → max → reject: threads beyond core are created only once the queue is full. Many people assume the pool grows to max first and queues afterwards."
---

## Short answer

Creating an OS thread **costs memory (~1 MB stack) and time**, and `new Thread()` per task has **no limit**. A **thread pool reuses threads** and adds a queue and a rejection policy.

```mermaid
flowchart TD
  T["New task"] --> C{"Below core threads?"}
  C -->|"yes"| N["Create new thread"]
  C -->|"no"| Q{"Queue has room?"}
  Q -->|"yes"| W["Wait in queue"]
  Q -->|"no"| M{"Below max threads?"}
  M -->|"yes"| N
  M -->|"no"| R["Reject"]
```

**3 points to say:**

1. **`Executor`** only has `execute`; **`ExecutorService`** adds `submit`, `invokeAll`, `shutdown`; **`ThreadPoolExecutor`** is the implementation with core/max, queue, rejection policy.
2. Task intake order: **core → queue → max → reject**.
3. `submit` **hides errors in the `Future`** (call `get()` or log); shut down with **`shutdown` → `awaitTermination` → `shutdownNow`**.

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

`execute` lets the exception kill the worker and reach the `UncaughtExceptionHandler`; `submit` **stores it in the `Future`**, and if nobody calls `get()` the error silently disappears. Details and where to catch errors are in [Where does an exception go in an executor or @Async method](/en/interview/concurrency/exception-in-executor-and-async-thread/).

## 4. How do you shut a pool down properly?

| Method | New tasks | Running / queued tasks |
|---|---|---|
| `shutdown()` | rejected | run to completion |
| `shutdownNow()` | rejected | interrupts running tasks, returns the unstarted ones |

The standard pattern: `shutdown()` → `awaitTermination(30, SECONDS)` → if not done, `shutdownNow()`. Tasks that ignore interrupts keep running. Java 19+: `ExecutorService` is `AutoCloseable`, usable with try-with-resources.

## Follow-up questions

- **Do idle threads use CPU?** No: they're parked in `queue.take()` and only cost stack memory. To reclaim core threads, use `allowCoreThreadTimeOut(true)`.
- **502s during Spring Boot deploys?** Without graceful shutdown (`server.shutdown=graceful`) and a sensible preStop, in-flight requests get cut off.
- **How do you make pools easy to operate?** Name threads through a `ThreadFactory` for readable thread dumps; measure queue size and active count.
- **Trap:** "`submit` is safer than `execute`." It just hides the error in the `Future`; forget `get()` and the error log is gone.
