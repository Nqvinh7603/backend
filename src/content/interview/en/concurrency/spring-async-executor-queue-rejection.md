---
title: "What happens when an `@Async` pool’s queue is full or threads are exhausted? How do you configure the executor?"
level: mid
access: pro
order: 430
subtopic: async-virtual-threads
tags: [spring, async, thread-pool, rejection]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, thread-pool-sizing, exception-in-executor-and-async-thread, spring-boot-graceful-shutdown-what-it-waits-for]
quiz:
  question: "A `ThreadPoolTaskExecutor` has core=2, max=2, queue=100, default `AbortPolicy`. There are already 102 `@Async` tasks waiting or running. What happens when a 103rd task is submitted?"
  options:
    - "It waits in the queue until a thread is free"
    - "Extra threads are created above max because `@Async` is background work"
    - "`RejectedExecutionException` is thrown immediately"
    - "It runs synchronously on the caller thread (default CallerRunsPolicy)"
  answer: 2
  why: "Two threads busy and 100 in the queue means the pool is full. `AbortPolicy` is the default for `ThreadPoolExecutor`, not CallerRuns. CallerRuns only applies when you set that policy."
---

## Short answer

`@Async` uses a **`TaskExecutor`**. The pool has **core/max threads and a bounded queue**; when full you get **`RejectedExecutionException`** by default. Give each workload its **own executor** with queue limits and metrics.

```mermaid
flowchart TD
  A["@Async submit"] --> P{"Free thread?"}
  P -->|"yes"| W["Run task"]
  P -->|"no"| Q{"Queue space?"}
  Q -->|"yes"| W2["Enqueue"]
  Q -->|"full"| R["RejectedExecutionException<br/>or other policy"]
```

**3 points to say:**

1. Boot’s default: bounded pool + queue; not unlimited threads.
2. Full queue → reject or run on caller depending on policy.
3. Separate executors (mail, reports…) so one backlog does not stall the whole app.

## 1. What does real configuration look like?

Like a ticket desk: fixed staff and a max line length; beyond that you turn people away instead of opening infinite counters.

```yaml
spring.task.execution.pool.core-size: 4
spring.task.execution.pool.max-size: 8
spring.task.execution.pool.queue-capacity: 200
```

```java
@Bean(name = "mailExecutor")
Executor mailExecutor() {
  ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();
  ex.setCorePoolSize(2);
  ex.setMaxPoolSize(4);
  ex.setQueueCapacity(50);
  ex.setThreadNamePrefix("mail-");
  ex.initialize();
  return ex;
}
@Async("mailExecutor")
public void sendReceipt(...) { ... }
```

For proxy/`this` and transactions, see [@Async pitfalls](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).

## 2. How do you pick a rejection policy?

| Policy | When the queue is full |
|---|---|
| `AbortPolicy` (default) | Throws `RejectedExecutionException` |
| `CallerRunsPolicy` | Caller thread runs the task (slows the request) |
| `DiscardPolicy` | Drops the task silently |

Payments or mail: **do not discard**; log, metric, and durable fallback.

## 3. What do you watch in production?

- Active count, queue size, reject count (Micrometer on `ThreadPoolTaskExecutor`).
- Graceful shutdown: queued tasks may be dropped unless `await-termination` is enabled; see [graceful shutdown](https://steelreed.com/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).
- Exceptions on async threads: [where they go](https://steelreed.com/interview/concurrency/exception-in-executor-and-async-thread/).

## Follow-ups

- **`@Async` on virtual threads?** Spring 6.1+ can use VT executors; you still need **concurrency limits**, not just thread count.
- **Unbounded queue (`Integer.MAX_VALUE`)?** OOM when producers outpace consumers.
- **Trap:** “`@Async` never blocks the request.” The HTTP thread returns early, but tasks can still be rejected or fail silently if the pool is saturated.