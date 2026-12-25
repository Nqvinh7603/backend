---
title: "What happens when an `@Async` pool’s queue is full or threads are exhausted? How do you configure the executor?"
level: mid
access: pro
order: 430
subtopic: async-virtual-threads
tier: extended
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
  wrong:
    - "The queue already holds its 100 tasks, so there is no room to wait in."
    - "max is a hard cap; the pool never creates threads beyond it, whatever kind of task it is."
    - "The default is `AbortPolicy`, so the pool throws. To have the caller run the task you must set `CallerRunsPolicy` yourself."
---

## Short answer

By default the `@Async` pool has an **unbounded queue**: it never fills up, it just eats memory. Once you **bound the queue**, a full pool throws **`RejectedExecutionException`**.

```mermaid
flowchart TD
  A["@Async submit"] --> P{"Fewer than core threads?"}
  P -->|"yes"| W["New thread runs it"]
  P -->|"no"| Q{"Queue space?"}
  Q -->|"yes"| W2["Enqueue"]
  Q -->|"full"| M{"Fewer than max threads?"}
  M -->|"yes"| W
  M -->|"no"| R["RejectedExecutionException<br/>or other policy"]
```

**3 points to say:**

1. Boot defaults to 8 threads; set `queue-capacity` yourself.
2. Rejection needs a full queue and max threads.
3. Separate executors per kind of work.

## 1. What does real configuration look like?

Like a ticket desk: fixed staff and a max line length; beyond that you turn people away instead of opening infinite counters.

```yaml
spring.task.execution.pool.core-size: 4
spring.task.execution.pool.max-size: 8
spring.task.execution.pool.queue-capacity: 200
```

```java
@Bean(name = "mailExecutor", defaultCandidate = false)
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

Without `defaultCandidate = false`, declaring your own `Executor` makes Boot drop its default pool, and the `spring.task.execution.pool.*` settings no longer apply.

For proxy/`this` and transactions, see [@Async pitfalls](https://steelreed.com/en/interview/concurrency/spring-async-pitfalls/).

## 2. How do you pick a rejection policy?

| Policy | When the pool is full |
|---|---|
| `AbortPolicy` (default) | Throws `RejectedExecutionException` |
| `CallerRunsPolicy` | Caller thread runs the task (slows the request) |
| `DiscardPolicy` | Drops the task silently |

Payments or mail: **do not discard**; log, metric, and durable fallback.

## 3. What do you watch in production?

- Active count, queue size, reject count (Micrometer on `ThreadPoolTaskExecutor`).
- Graceful shutdown: queued tasks may be dropped unless `await-termination` is enabled; see [graceful shutdown](https://steelreed.com/en/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).
- Exceptions on async threads: [where they go](https://steelreed.com/en/interview/concurrency/exception-in-executor-and-async-thread/).

## Follow-ups

- **`@Async` on virtual threads?** `spring.threads.virtual.enabled=true` switches Boot to `SimpleAsyncTaskExecutor`, with no pool and no queue; you still need a **concurrency limit**.
- **Unbounded queue (`Integer.MAX_VALUE`)?** OOM when producers outpace consumers.
- **Trap:** “`@Async` never blocks the request.” The HTTP thread returns early, but tasks can still be rejected or fail silently if the pool is saturated.