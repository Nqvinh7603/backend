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
### Why thread pools
Creating an OS thread per job is **expensive** (~1 MB stack) and **unbounded**. A **thread pool** keeps a few threads and a task queue; `ExecutorService` is the interface to submit tasks and manage the pool's lifecycle.

- `execute(runnable)`: fire and forget
- `submit(callable)`: get the result through a `Future`
- `invokeAll(tasks, 2, SECONDS)`: wait for all, with a deadline

### How a task is handled
The pool **grows past `core` only when the queue is full**. With an unbounded queue, `max` and the rejection policy never take effect.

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

### Configuring a pool for production
Declare your own `ThreadPoolExecutor` with a **bounded queue**, a deliberate rejection policy and named threads. Shut down: `shutdown()` → bounded `awaitTermination` → `shutdownNow()`.

| Decision | Suggestion |
| --- | --- |
| Threads, CPU bound | ≈ number of cores |
| Threads, I/O bound | cores × (1 + wait/compute) |
| Overload: report error | `AbortPolicy`, return 503 |
| Overload: back-pressure | `CallerRunsPolicy` |

### Virtual threads
JVM-managed threads, cheap enough to create millions. When one blocks on I/O, the JVM **unmounts it from its carrier**. They raise **throughput** for I/O waits; they don't cut latency.

| 10,000 jobs waiting 1 second | Time |
| --- | --- |
| Pool of 200 platform threads | 50,210 ms |
| A virtual thread per task | 1,050 ms |
| 1,000 `synchronized` tasks of 100 ms, JDK 21, 10 cores | 10,394 ms (pinning) |

### ThreadLocal in a pool
Pool threads survive each task, so a value never `remove()`d leaks into **the next task**. Wherever you `set`, `remove()` in a `finally` right there.

```java
try {
  if (user != null) CURRENT_USER.set(user);
  audit(CURRENT_USER.get());
} finally {
  CURRENT_USER.remove();
}
```

### Remember
- Don't pool virtual threads; limit them with a `Semaphore`.
- Separate pools per kind of work (bulkhead).
- Java 24 removes `synchronized` pinning (JEP 491).
- Thread count is capped by the narrowest resource behind it.
### Interview points
- When does a pool grow past core? → Only once the queue is full.
- Do virtual threads make code faster? → No, they raise throughput for I/O waits.
- How to size a pool? → Start with the formula, cap by the DB, load-test.
### Common mistakes
- `newFixedThreadPool`: unbounded queue, overload means silent OOM.
- `submit()` without `get()`: exceptions are swallowed.
- Forgetting `ThreadLocal.remove()`: anonymous requests audited under another user.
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

A service sends email through `Executors.newFixedThreadPool(10)`. Normally an email takes 50 ms, so ten threads send 200 a second, more than enough. Then a promotion starts and the SMTP server slows down to 2 seconds per email. The same ten threads now send 5 a second, while new emails keep arriving as before.

Whatever can't be sent sits in the queue. It reaches 200,000, the heap keeps climbing, and the pod dies with an `OutOfMemoryError`. Nothing in the log had mentioned overload, and all 200,000 emails are gone with the pod.

## The pool only adds threads once the queue is full

`newFixedThreadPool` uses a queue without a limit. To have one, you create a `ThreadPoolExecutor` yourself. The order in which it takes on work is not what most people guess.

```mermaid
flowchart LR
  T["New task"] --> C{"core full?"}
  C -->|"yes"| Q{"queue has room?"}
  Q -->|"no"| M{"below max?"}
  M -->|"no"| R["reject"]
```

Take a pool with core 10, max 50 and room for 500 in the queue, and pour slow tasks into it. At task 510 there are still only 10 threads running, because the other 500 have room to wait. Task 511 is the one that makes the pool open an 11th thread. Task 551 is rejected. So with an unlimited queue, whatever you set as max makes no difference.

```java
var cpuPool = new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(500),                 // bounded queue
        new ThreadPoolExecutor.AbortPolicy());         // full: RejectedExecutionException
```

The last argument is what to do when it is full. `AbortPolicy` throws, so you can return a 503 to the caller; I usually start here because the problem shows at once. `CallerRunsPolicy` makes the submitting thread do the work itself, which slows the sender down. Don't use it when the sender is a Netty event loop or a thread reading from Kafka.

For email, though, a rejected task is also a lost one. Work that must not be lost goes into a table or a message broker first, and the in-memory pool is only where it gets processed.

## How many threads are enough

For pure computation, use as many threads as cores; more of them only fight over the CPU. For work that waits, count the waiting in: cores times (1 + wait time divided by compute time). On 8 cores, with 40 ms waiting for the database and 10 ms of computing per task, that is about 40 threads.

That number is only a starting point. If the database pool has 20 connections, opening 200 threads leaves 180 of them in line. Find the narrowest thing behind you, size for that, then measure under real load. And give each kind of work its own pool, so slow email doesn't take all the threads away from payments.

## When most of the time is waiting

While it calls HTTP or a database, a thread does almost nothing but wait. Since Java 21 there are virtual threads for this kind of work. When one waits for I/O, the JVM takes it off the real thread (the carrier thread) so the real one can do something else, and you can open tens of thousands. One virtual thread per task, thrown away when done, no pool needed.

```java
var dbPermits = new Semaphore(30);                     // = HikariCP connections
try (var io = Executors.newVirtualThreadPerTaskExecutor()) {   // close() waits for every task
    io.submit(() -> {
        dbPermits.acquire();
        try { return repo.load(id); } finally { dbPermits.release(); }
    });
}
```

Dropping the pool also drops the limit it was keeping for you. The `Semaphore` above takes its place: 30 tasks may touch the database at a time and the rest wait, and waiting on a virtual thread is cheap. A single request doesn't get faster; you just serve more of them at the same time. CPU-heavy work still belongs in a fixed pool.

If you are on JDK 21 to 23, look carefully before you switch this on. In those versions, waiting for I/O inside a `synchronized` block makes the virtual thread hold on to the real thread, which is called pinning. JDK 24 fixed it, apart from a few cases such as waiting in native code.

## Three things that get lost without a word

Exceptions come first. `submit()` puts the error into the `Future`, and if nobody calls `get()` it stays there, with nothing in the log. Either read the `Future`, or put a `try/catch` with a log line inside the task.

The second is the line between requests. Pool threads are reused, so a `ThreadLocal` nobody cleaned up shows one person's data to the next:

```java
try { CURRENT_USER.set(user); handle(request); }
finally { CURRENT_USER.remove(); }                     // remove where you set
```

The third is work in progress during a deploy. Call `shutdown()` to stop taking new tasks, wait up to 30 seconds or so with `awaitTermination`, then call `shutdownNow()`. For the pool Spring Boot creates for you, turn on `spring.task.execution.shutdown.await-termination` and set `await-termination-period`; by default it doesn't wait.

To start several calls and combine their results, continue with [part 4 on CompletableFuture](https://steelreed.com/en/posts/completablefuture-va-lap-trinh-bat-dong-bo/).

## Exercises

### Exercise 1: Review a price fetcher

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

### Exercise 2: Slower after turning on virtual threads

JDK 21, a 10-core machine, `spring.threads.virtual.enabled=true` just turned on. Throughput drops from 1,200 to 90 requests/s while CPU sits at 5%. JFR has thousands of `jdk.VirtualThreadPinned` events, with stacks stopping inside `synchronized` in an old JDBC driver. What is going on, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
The driver waits for I/O inside `synchronized`, so each virtual thread holds on to a real one. The machine has 10 real threads, which means only about 10 requests can run at a time and the rest wait. CPU is low because everyone is waiting.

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
