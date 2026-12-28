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

By default the `@Async` pool has an unbounded queue, so it never fills up and slowly eats memory. Once you bound the queue, a full pool throws `RejectedExecutionException`.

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

## 1. Core 4, max 8, queue 200: the 209th task is rejected

```yaml
spring.task.execution.pool.core-size: 4
spring.task.execution.pool.max-size: 8
spring.task.execution.pool.queue-capacity: 200
```

Suppose no task has finished yet. The first four get a thread at once and the next 200 go into the queue. Only when the queue is full does the pool add threads, for tasks 205 to 208. Task 209 is rejected, and the exception is thrown right where the `@Async` method was called.

## 2. A separate executor for sending mail

If the mail server is slow, only the mail pool fills up and other background work keeps running.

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

Without `defaultCandidate = false`, Boot drops its default pool and the `spring.task.execution.pool.*` settings stop applying. For proxy and transaction problems, see [@Async pitfalls](https://steelreed.com/en/interview/concurrency/spring-async-pitfalls/).

## 3. Rejection policies for a full pool

| Policy | When the pool is full |
|---|---|
| `AbortPolicy` (default) | Throws `RejectedExecutionException` |
| `CallerRunsPolicy` | Caller thread runs the task (slows the request) |
| `DiscardPolicy` | Drops the task silently |

Don't use `DiscardPolicy` for payments or mail. Save the work in the DB first so it can be run again.

## 4. Watching the queue and shutting the pool down in production

Micrometer already measures active threads and queue length; count rejections yourself in a `RejectedExecutionHandler`. At shutdown, queued tasks may be dropped unless `await-termination` is on, see [graceful shutdown](https://steelreed.com/en/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/). For errors inside a task, see [where exceptions go](https://steelreed.com/en/interview/concurrency/exception-in-executor-and-async-thread/).

## Follow-up questions

- **What about `@Async` on virtual threads?** `spring.threads.virtual.enabled=true` switches Boot to `SimpleAsyncTaskExecutor`, with no pool and no queue. You still need `spring.task.execution.simple.concurrency-limit`.
- **What is wrong with an unbounded queue?** If tasks arrive faster than they finish, the heap runs out, and `max-size` never comes into play.
- **Trap:** Adding `@Async` and assuming mail can't break the request. When the pool is full the exception is thrown inside the request, and if you don't catch it the user gets a 500.
