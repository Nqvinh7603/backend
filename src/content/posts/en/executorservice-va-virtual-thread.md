---
title: "ExecutorService, thread pools and virtual threads in Java"
description: "SMTP slows from 50 ms to 2 seconds, the queue grows to 200,000 emails and the pod dies without a line in the log. How to choose the queue, the number of threads and what to do when full, and when virtual threads can replace the pool."
date: 2026-11-17
area: concurrency
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [executorservice, thread-pool, rejection-policy, virtual-threads, threadlocal]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · [2. Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock) · **3. ExecutorService and virtual threads** · [4. CompletableFuture](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
An executor has to answer three questions: how many tasks run at once, how many may wait, and what happens when it is full. `newFixedThreadPool` leaves the last two open, so overload ends in running out of memory. For work that mostly waits on the network or a database, use virtual threads, with a `Semaphore` so you don't flood whatever is behind them.
:::

::::sheet
### Thread pools and `ExecutorService`
A **thread pool** reuses a set of threads and keeps waiting tasks in a queue. `ExecutorService` is the interface for submitting tasks and shutting the pool down.

- `execute(runnable)` runs a task without returning a result
- `submit(callable)` returns the result through a `Future`
- `invokeAll(tasks, 2, SECONDS)` waits for all, at most 2 seconds

### How `ThreadPoolExecutor` accepts a task
The pool creates threads beyond `core` only when the queue is full. With an unbounded queue, `max` never takes effect.

```mermaid
flowchart TD
  A["Submit task"] --> B{"threads < core?"}
  B -->|yes| C["Create a thread"]
  B -->|no| D{"Queue has room?"}
  D -->|yes| E["Enqueue"]
  D -->|no| F{"threads < max?"}
  F -->|yes| G["Create extra thread"]
  F -->|no| H["Rejection policy"]
```

### Thread count, queue and rejection policy
Create your own `ThreadPoolExecutor` with a bounded queue and an explicit **rejection policy**. To stop it, call `shutdown()`, wait with `awaitTermination`, and call `shutdownNow()` if time runs out.

| Decision | Suggestion |
| --- | --- |
| Threads for computation | ≈ number of cores |
| Threads for I/O waits | cores × (1 + wait time/compute time) |
| Report an error on overload | `AbortPolicy`, return 503 |
| Slow the sender on overload | `CallerRunsPolicy` |

### Virtual threads for I/O waits
A **virtual thread** is managed by the JVM and very cheap. While it waits for I/O, its carrier thread can run something else. The server handles more requests at once, but each one is no faster.

| 10,000 jobs waiting 1 second | Time |
| --- | --- |
| Pool of 200 platform threads | 50,210 ms |
| A virtual thread per task | 1,050 ms |
| 1,000 `synchronized` tasks of 100 ms, JDK 21, 10 cores | 10,394 ms (pinning) |

### Clearing `ThreadLocal` in a thread pool
Pool threads are reused, so a `ThreadLocal` value you don't clear leaks into the next task. Call `remove()` in a `finally` right where you called `set`.

```java
try {
  if (user != null) CURRENT_USER.set(user);
  audit(CURRENT_USER.get());
} finally {
  CURRENT_USER.remove();
}
```

### Remember
- Don't pool virtual threads, limit them with a `Semaphore`.
- Give each kind of work its own pool (bulkhead).
- Since Java 24, `synchronized` no longer causes **pinning** (JEP 491).
- Size the pool by the scarcest resource, usually database connections.
### Interview points
- When does a pool create threads beyond core? → When the queue is full.
- Do virtual threads make code faster? → No, they raise throughput for I/O waits.
- How do you size a pool? → Use the formula, cap it by the connections, then load-test.
### Common mistakes
- The queue of `newFixedThreadPool` has no limit, so overload uses up the memory.
- Calling `submit()` without `get()` hides exceptions.
- Forgetting `ThreadLocal.remove()` puts the wrong user in the audit log.
::::

::::lab
**Task:** Run 10,000 transfers for MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.exec`), each asking a fake bank that takes 100 ms: compare a fixed pool with virtual threads, then get the virtual threads pinned.

**Write yourself:** `BankCheck`, `TransferBatch.run`, `ExecDemo` · **Agent may help with:** timing.

1. Create interface `BankCheck` with `boolean verify(String accountId)` and a fake that calls `Thread.sleep(100)`.
2. Write `TransferBatch.run(ExecutorService pool, int n, boolean lockSender)`: submit n tasks, wait for every `Future`, return how many were approved.
3. Write `ExecDemo <mode> <n>`: open the `ExecutorService` with try-with-resources, print wall time and `ThreadMXBean.getPeakThreadCount()`.
4. Run `fixed` (`newFixedThreadPool(200)`) and `virtual` (`newVirtualThreadPerTaskExecutor()`) with n = 10,000; work out the 5 seconds by hand first.

### What you should see
```text
fixed   10,000 transfers, approved 10,000, wall 5,214 ms, peak threads 206
virtual 10,000 transfers, approved 10,000, wall 156 ms, peak threads 17
```

### Break it
Turn on `lockSender`: wrap `verify` in `synchronized (sender)` and run on JDK 21. A virtual thread sleeping inside a monitor is pinned to its carrier, so a 10-core machine makes only 10 calls at a time: 1,000 transfers take `10,367 ms`, 10,000 take `103,436 ms`, and `-Djdk.tracePinnedThreads=short` prints `reason:MONITOR`. On JDK 25 (JEP 491), 1,000 take only `128 ms`.

### Questions the agent asks you
- Why does a 200-thread fixed pool take about 5 seconds, and what happens with 10,000 threads?
- On Java 21, what replaces `synchronized` to stop the pinning, and why?
- The real bank accepts only 50 connections: how do you limit 10,000 virtual threads?
::::

A service sends email through `Executors.newFixedThreadPool(10)`. Normally an email takes 50 ms, so ten threads send 200 a second. Then a promotion starts, the SMTP server slows to 2 seconds per email, and they send only 5 a second. The queue reaches 200,000, the pod dies with an `OutOfMemoryError`, and all 200,000 emails are gone with it.

## Bounding the queue and choosing a rejection policy

**`newFixedThreadPool` has an unlimited queue. Create a `ThreadPoolExecutor` yourself so overload fails at once instead of filling the memory.**

```mermaid
flowchart LR
  T["New task"] --> C{"core full?"}
  C -->|"yes"| Q{"queue has room?"}
  Q -->|"no"| M{"below max?"}
  M -->|"no"| R["reject"]
```

The pool queues tasks first and only creates more threads once the queue is full. With core 10, max 50 and room for 500 in the queue:

| Task number | What happens |
| --- | --- |
| 510 | Still only 10 threads running, 500 tasks waiting |
| 511 | The 11th thread opens |
| 551 | Rejected |

So with an unlimited queue, whatever you set as max makes no difference.

```java
var cpuPool = new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(500),                 // bounded queue
        new ThreadPoolExecutor.AbortPolicy());         // full: RejectedExecutionException
```

The rejection policy decides what happens when both the pool and the queue are full:

- `AbortPolicy` throws, so you can return a 503. Start here.
- `CallerRunsPolicy` makes the submitting thread do the work, which slows the sender down. Don't use it when the sender is a Netty event loop or a thread reading from Kafka.

Work that must not be lost, like email, goes into a table or a message broker first, and the pool picks it up from there.

## Sizing a pool for CPU work and for I/O waits

**For computation, use as many threads as cores. For work that waits, use more, but no more than the scarcest resource they share.**

| Kind of work | Number of threads |
| --- | --- |
| Pure computation | The number of cores. More only compete for the CPU |
| Work that waits | Cores × (1 + wait time / compute time) |

On 8 cores, with 40 ms of waiting and 10 ms of computing per task, that is about 40 threads. It is only a starting point: with 20 database connections, 200 threads leave 180 in line. Measure under real load.

Give each kind of work its own pool, so slow email doesn't take all the threads away from payments.

## Virtual threads for I/O waits, limited by a Semaphore

**Waiting on a virtual thread is cheap, so use one per task without a pool, and limit how many run at once with a `Semaphore`.**

Since Java 21, when a virtual thread waits for I/O, the JVM takes it off the real thread (the carrier thread) so the real one can do something else.

```java
var dbPermits = new Semaphore(30);                     // = HikariCP connections
try (var io = Executors.newVirtualThreadPerTaskExecutor()) {   // close() waits for every task
    io.submit(() -> {
        dbPermits.acquire();
        try { return repo.load(id); } finally { dbPermits.release(); }
    });
}
```

- A single request doesn't get faster; the server just handles more of them at the same time.
- CPU-heavy work still belongs in a fixed pool.
- On JDK 21 to 23, waiting for I/O inside a `synchronized` block makes the virtual thread hold on to the real one (pinning). JDK 24 fixed it, apart from a few cases such as waiting in native code.

## Handling exceptions, ThreadLocal and shutdown in a thread pool

**A thread pool can lose exceptions, leak data between requests and drop unfinished work without a line in the log.**

| Problem | Why | How to avoid it |
| --- | --- | --- |
| Lost exception | `submit()` puts it in the `Future` and nobody calls `get()` | Read the `Future`, or `try/catch` and log inside the task |
| Previous request's data leaks | Threads are reused and the `ThreadLocal` wasn't cleared | `remove()` in `finally` |
| Work lost during a deploy | The pool doesn't wait for running tasks | `shutdown()`, `awaitTermination` for 30 seconds or so, then `shutdownNow()` |

```java
try { CURRENT_USER.set(user); handle(request); }
finally { CURRENT_USER.remove(); }                     // remove where you set
```

The pool Spring Boot creates for you doesn't wait by default. Turn on `spring.task.execution.shutdown.await-termination` and set `await-termination-period`.

To start several calls and combine their results, continue with [part 4 on CompletableFuture](https://steelreed.com/en/posts/completablefuture-va-lap-trinh-bat-dong-bo/).

## Exercises

### Exercise 1: Limit concurrent requests with virtual threads

`fetchPrice(id)` takes 100 to 300 ms and now and then fails or hangs. The supplier allows at most 10 requests at a time, and 100 ids must be done within 4 seconds. The AI wrote this function and says it is "safe because the machine only has 10 cores". Find the bugs and fix them.

```java
Map<Integer, Long> fetchAll(List<Integer> ids) throws Exception {
    Map<Integer, Long> prices = new HashMap<>();
    try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
        var futures = ids.stream().map(id -> ex.submit(() -> fetchPrice(id))).toList();
        for (int i = 0; i < ids.size(); i++) prices.put(ids.get(i), futures.get(i).get());
    }
    return prices;
}
```

::::deep[Solution to Exercise 1]
The number of cores doesn't limit virtual threads. All 100 requests go out together and the supplier answers 429. Write a fake `fetchPrice` that records the highest number of simultaneous calls, and you will see 100.

The other two bugs are in collecting the results. There is no deadline, so one hanging request hangs the whole function. And a single `get()` that throws loses the prices you already have.

The fix: wrap `fetchPrice` in a `Semaphore(10)`, submit everything with `invokeAll(tasks, 4, SECONDS)` so late tasks are cancelled, then read each `Future` and collect errors into a `failures` map returned along with the results.
::::

### Exercise 2: Throughput drops with virtual threads on JDK 21

JDK 21, a 10-core machine, `spring.threads.virtual.enabled=true` just turned on. Throughput drops from 1,200 to 90 requests/s while CPU sits at 5%. JFR has thousands of `jdk.VirtualThreadPinned` events, with stacks stopping inside `synchronized` in an old JDBC driver. What is going on, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
The driver waits for I/O inside `synchronized`, so each virtual thread holds on to a real one. The machine has 10 real threads, which means only about 10 requests can run at a time and the rest wait. CPU is low because the threads are all waiting for I/O.

In the first 15 minutes, turn the flag off so Tomcat goes back to its old pool, and keep the JFR recording.

The real fix is moving to JDK 25 or upgrading the driver. Run the load test again before you turn the flag back on, and check whether `jdk.VirtualThreadPinned` still shows up. If it does, what is left is waiting in native code.
::::

## Useful phrases for interviews

- "I never use `Executors.newFixedThreadPool` in production because its queue is unbounded; I'd rather reject work visibly than run out of memory silently."
- "The pool only grows past its core size once the queue is full, which surprises a lot of people."
- "Virtual threads improve throughput for I/O-bound work, not latency, and you limit concurrency with a semaphore instead of a pool."
- "Anything we put in a `ThreadLocal` gets removed in a `finally` block, because pool threads are reused across requests."
- "I size an I/O-bound pool from the wait-to-compute ratio, then cap it by the narrowest resource downstream, usually the connection pool."
- "With `submit`, an exception sits inside the Future until somebody calls `get`, so fire-and-forget tasks use `execute` or log inside the task."
- "On shutdown we call `shutdown`, wait with a timeout, and only then fall back to `shutdownNow`."
- "On Java 21 to 23, blocking inside `synchronized` pins a virtual thread to its carrier; Java 24 fixed that."
