---
title: "ExecutorService, thread pools and virtual threads in Java"
description: "Why services die from a growing queue or hang on shutdown; choosing queues, rejection policies and pool sizes; virtual threads since Java 21, pinning before and after JDK 24, ThreadLocal leaks; reviewing AI-written executor code."
date: 2026-11-17
area: concurrency
level: senior
kind: concept
series: backend-fundamentals
tags: [executorservice, thread-pool, rejection-policy, virtual-threads, threadlocal]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · [2. Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock) · **3. ExecutorService and virtual threads** · [4. CompletableFuture](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
```mermaid
flowchart LR
  T["New task"] --> C{"core full?"}
  C -->|"yes"| Q{"queue has room?"}
  Q -->|"no"| M{"below max?"}
  M -->|"no"| R["reject"]
```

- `ThreadPoolExecutor`: fill `core` → queue → only when the queue is **full**, grow to `max` → then reject.
- `newFixedThreadPool` uses an unbounded queue: overload never rejects, it just runs out of memory silently.
- The thread count is capped by the narrowest resource behind it (DB connections), not just by cores.
- **Virtual threads** raise throughput for I/O waits, not latency; don't pool them, limit them with a `Semaphore`.
- Since JDK 24, `synchronized` no longer pins virtual threads; `ThreadLocal` still needs `remove()` in `finally`.

**Read on if:** your service has `@Async`, hand-made executors, or you're about to turn on `spring.threads.virtual.enabled=true`.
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
| 1,000 `synchronized` tasks, JDK 21 | 10,394 ms (pinning) |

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

## 1. The problem

During a sale, the service sends email through `Executors.newFixedThreadPool(10)`. SMTP slows from 50 ms to 2 s, the queue grows to **200,000 tasks**, the heap climbs steadily and the pod dies with `OutOfMemoryError`. Not one "rejected" log line; every queued email dies with the pod.

## 2. Key idea

A pool is a few workers plus a waiting line. An unbounded line just turns overload into latency and memory until the whole process dies. A pool grows past `core` only when the queue is **full**; if the queue never fills, `max` and the rejection policy are useless.

Every executor must answer three questions: how many jobs run at once, how many may wait, and what happens when it's full.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Hand-declared `ThreadPoolExecutor`, bounded queue | CPU-bound work; one pool per kind of work (bulkhead) | tens of thousands of concurrent I/O waits |
| Virtual thread per task + `Semaphore` | DB, HTTP, fan-out, sequential blocking code | pure CPU work; JDK 21–23 with lots of `synchronized` around I/O |
| `AbortPolicy` | report overload clearly: return 503 or 429 | losing a task is unacceptable |
| `CallerRunsPolicy` | back-pressure: the submitter slows down | the submitter is an event loop (Netty, Kafka consumer) |
| `newFixedThreadPool`, `newCachedThreadPool` | demos, tests | production |

### 2.1 How many threads?

- **CPU bound**: ≈ number of cores.
- **I/O bound**: ≈ cores × (1 + wait / compute). 8 cores, 40 ms DB wait, 10 ms compute: 40 threads.
- Then cap by the narrowest resource: 200 threads calling a DB with 20 HikariCP connections means 180 threads waiting.

### 2.2 How are virtual threads different?

Virtual threads are managed by the JVM and cheap enough to create millions. When one blocks on I/O, the JVM unmounts it from its **carrier thread** (an OS thread; by default one per core). It is **pinned** when it blocks and can't be unmounted: on JDK 21–23 that's blocking inside `synchronized`; JDK 24 (JEP 491) removed that case, leaving mostly native calls.

Pool threads don't die, so a `ThreadLocal` without `remove()` leaks into the next task: an anonymous request gets audited under someone else's name.

## 3. In Java

An explicit pool, virtual threads limited by a `Semaphore`, `ThreadLocal` cleaned in the right place.

```java
var cpuPool = new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(500),                 // bounded queue
        new ThreadPoolExecutor.AbortPolicy());         // full: RejectedExecutionException

var dbPermits = new Semaphore(30);                     // = HikariCP connections
try (var io = Executors.newVirtualThreadPerTaskExecutor()) {   // close() waits for all tasks
    io.submit(() -> {
        dbPermits.acquire();
        try { return repo.load(id); } finally { dbPermits.release(); }
    });
}

try { CURRENT_USER.set(user); handle(request); }
finally { CURRENT_USER.remove(); }                     // remove where you set
```

Other languages: Go uses buffered channels or `semaphore.Weighted`; Node.js limits with `p-limit`.

::::deep[Exceptions in tasks, and shutting a pool down properly]
- `submit(...)` **stores the exception in the `Future`**: no log, no handler. If nobody calls `get()`, the error vanishes. With `execute(...)` the exception kills the worker and reaches the `UncaughtExceptionHandler`.
- `@Async` methods returning `void` send errors to `AsyncUncaughtExceptionHandler`, which only logs by default.
- Pool threads are non-daemon: forget to shut down and the JVM won't exit. Use `shutdown()` → a bounded `awaitTermination` (say 30 s) → `shutdownNow()`. Spring beans (`ThreadPoolTaskExecutor`) shut down when the context closes.
- MDC and `SecurityContext` live in `ThreadLocal` and don't cross to another executor by themselves: use a `TaskDecorator` to carry them.
::::

## 4. Working with AI

**Hand to AI:** load tests that measure wall time and `getPeakThreadCount()`; a `ThreadPoolExecutor` config from numbers you provide; summarising a thread dump or JFR recording into "which pool is full, which thread waits on what".

**Check in AI-written code:**

- [ ] No `newFixedThreadPool` or `newCachedThreadPool` in production; queues are bounded.
- [ ] The rejection policy is chosen on purpose and rejections are counted.
- [ ] Every `submit()` has someone reading the `Future`, or a `try/catch` + log inside the task.
- [ ] Virtual threads aren't pooled; a `Semaphore` guards the resource behind them.
- [ ] Every `ThreadLocal.set` has a `remove()` in `finally`; the JDK version is stated.

## 5. Exercises

### Exercise 1: Review a price fetcher

100 product ids; `fetchPrice(id)` takes 100–300 ms, sometimes fails, rarely hangs. The supplier allows at most 10 concurrent requests; the batch must finish within 4 seconds. The AI wrote the code below, saying "safe because the machine only has 10 cores". Find the bugs and fix it.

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
1. Cores don't limit virtual threads: all 100 requests fire at once and the supplier returns 429.
2. No deadline: one hanging request hangs the whole batch.
3. One `get()` that throws loses every result.

Test: a fake `fetchPrice` that records the peak number of concurrent calls (it reports 100), plus one id that hangs forever (the method never returns).

Fix: a `Semaphore(10)` around `fetchPrice`; `invokeAll(tasks, 4, SECONDS)` to cancel overdue tasks; walk each `Future` and collect errors into a `failures` map instead of throwing.
::::

### Exercise 2: Read an incident

JDK 21, a 10-core machine, `spring.threads.virtual.enabled=true` just turned on. Throughput drops from 1,200 to 90 requests/s with CPU at 5%. JFR shows thousands of `jdk.VirtualThreadPinned` events, with stacks stopping inside `synchronized` in an old JDBC driver. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** pinning. The driver blocks on I/O inside `synchronized`, each virtual thread holds one of the 10 carriers, so only about 10 requests run at once.
- **15 minutes:** turn the flag off so Tomcat goes back to its platform thread pool; keep the JFR recording.
- **Root fix:** move to JDK 25 (JEP 491) or upgrade the driver; rerun the load test and check that `jdk.VirtualThreadPinned` only shows native cases.
::::

## Summary

- A pool grows past `core` only when the queue is full; an unbounded queue turns overload into OOM.
- The thread count is capped by the narrowest resource behind it, not just cores.
- Virtual threads are for I/O waits; don't pool them, limit them with a `Semaphore`.
- JDK 24+ doesn't pin virtual threads in `synchronized`; JDK 21–23 does.
- `ThreadLocal` in a pool: `remove()` in `finally`.

Read more: [Part 4: CompletableFuture](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).

## Useful phrases for interviews

- "I never use `Executors.newFixedThreadPool` in production because its queue is unbounded; I'd rather reject work visibly than run out of memory silently."
- "The pool only grows past its core size once the queue is full, which surprises a lot of people."
- "Virtual threads improve throughput for I/O-bound work, not latency, and you limit concurrency with a semaphore instead of a pool."
- "Anything we put in a `ThreadLocal` gets removed in a `finally` block, because pool threads are reused across requests."
- "I size an I/O-bound pool from the wait-to-compute ratio, then cap it by the narrowest resource downstream, usually the connection pool."
- "With `submit`, an exception sits inside the Future until somebody calls `get`, so fire-and-forget tasks use `execute` or log inside the task."
- "On shutdown we call `shutdown`, wait with a timeout, and only then fall back to `shutdownNow`."
- "On Java 21 to 23, blocking inside `synchronized` pins a virtual thread to its carrier; Java 24 fixed that."
