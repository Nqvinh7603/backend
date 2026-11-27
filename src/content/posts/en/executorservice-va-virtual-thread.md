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
  T["New task"] --> C["core full?"]
  C --> Q["room in queue?"]
  Q --> M["below max?"]
  M --> R["reject"]
```

- `ThreadPoolExecutor`: `core` busy → queue → only when the queue is **full** add threads up to `max` → then reject.
- `newFixedThreadPool` uses an unbounded queue: overload never rejects, it ends in a silent OOM.
- Pool size is capped by the narrowest resource downstream (DB connections), not just by core count.
- Virtual threads raise throughput for I/O waits, not latency; don't pool them, limit them with a `Semaphore`.
- Since JDK 24 `synchronized` no longer pins virtual threads; `ThreadLocal` still needs `remove()` in `finally`.

**Read on if:** your service has `@Async`, hand-made executors, or you're about to set `spring.threads.virtual.enabled=true`.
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

## 1. The real problem

During a promotion, a service sends emails through `Executors.newFixedThreadPool(10)`. SMTP slows from 50 ms to 2 s, the queue grows to 200,000 tasks, the heap climbs steadily and the pod dies with `OutOfMemoryError`. Not one "rejected" log line, and every queued email dies with the pod.

## 2. Why pools fail under overload

**Key idea:** a pool is a few workers plus a waiting line; an unbounded line just turns overload into latency and memory until the whole process dies.

```mermaid
flowchart TD
  A["Submit task"] --> B{"threads < core?"}
  B -->|yes| C["Start a new thread"]
  B -->|no| D{"Room in the queue?"}
  D -->|yes| E["Enqueue"]
  D -->|no| F{"threads < max?"}
  F -->|yes| G["Start an extra thread"]
  F -->|no| H["Rejection policy"]
```

A pool only grows past `core` once the queue is **full**; if the queue is never full, `max` and the rejection policy are useless. A buffered channel in Go, the Node.js worker pool and a database connection pool all face the same "what happens when it's full" question.

| Failure | What you see | Root cause |
| --- | --- | --- |
| Unbounded queue | latency creeps up, heap grows, then OOM | overload is never signalled to anyone |
| Too many threads | 200 threads waiting on 20 DB connections | thread count exceeds the downstream resource |
| Pool never shut down | the app won't exit after a deploy and gets killed mid-task | pool threads are non-daemon |
| `ThreadLocal` not cleared | an anonymous request is audited as someone else | the thread is reused for the next task |
| Pinned virtual threads | throughput drops after enabling virtual threads | blocking where the thread can't leave its carrier |

## 3. Mental model

**Key idea:** every executor must answer three questions: how much runs at once, how much may wait, and what happens when it's full.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Hand-declared `ThreadPoolExecutor` with a bounded queue | CPU-bound work, bulkheads (one pool per kind of work) | tens of thousands of concurrent I/O waits |
| One virtual thread per task + `Semaphore` | database, HTTP, fan-out, plain blocking code | pure CPU work, or JDK 21–23 with lots of `synchronized` around I/O |
| `AbortPolicy` | overload must be visible: return 503/429 | losing a task is unacceptable and there's nowhere to park it |
| `CallerRunsPolicy` | you want back-pressure: the submitter slows down | the submitter is an event loop (Netty, a Kafka consumer) |
| `newFixedThreadPool`, `newCachedThreadPool` | demos, tests | production |

Starting thread count: CPU-bound ≈ cores; I/O-bound ≈ cores × (1 + wait/compute); then cap it by the narrowest resource and measure under real load.

## 4. In Java

**Key idea:** declare pools explicitly, limit virtual threads with a `Semaphore`, and clear a `ThreadLocal` exactly where you set it.

```java
// Pool for CPU-bound work: bounded queue, overload fails loudly
var cpuPool = new ThreadPoolExecutor(8, 8, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(500), named("resize"),
        new ThreadPoolExecutor.AbortPolicy());

// I/O waits: one virtual thread per task, concurrency capped by a Semaphore
var dbPermits = new Semaphore(30);              // = HikariCP connection count
try (var io = Executors.newVirtualThreadPerTaskExecutor()) {
    io.submit(() -> {
        dbPermits.acquire();
        try { return repo.load(id); } finally { dbPermits.release(); }
    });
}

// ThreadLocal: wherever you set, remove() in a finally right there
try {
    CURRENT_USER.set(user);
    handle(request);
} finally {
    CURRENT_USER.remove();
}
```

Other languages: Go uses a buffered channel or `semaphore.Weighted`; C# has `SemaphoreSlim` and `Channel.CreateBounded`; Node.js limits with `p-limit` or `UV_THREADPOOL_SIZE`. The demos below ran on JDK 21 (the pinning part adds a JDK 25 number); read [part 1](/en/posts/thread-va-concurrency-co-ban) (interruption) and [part 2](/en/posts/race-condition-volatile-deadlock) (race conditions, happens-before) first.

::::deep[ExecutorService: why pools, ways to submit tasks]
Tomcat, `@Async`, `@Scheduled` and Kafka consumers all run on **thread pools**, and most thread-related production incidents (an OOM from a growing queue, an app that won't shut down, user A seeing user B's data) come down to pool configuration.

A `new Thread()` per task is **expensive** (~1 MB of stack, system calls), **unbounded** (10,000 requests = 10,000 threads = out of memory or past the OS limit) and has **no central control** (naming, error handling, clean shutdown). A pool keeps a few threads and a task queue; `ExecutorService` is the interface for submitting tasks and managing the lifecycle.

```java
ExecutorService pool = ...;
pool.execute(runnable);                 // fire and forget
Future<T> f = pool.submit(callable);    // get the result through a Future
List<Future<T>> all = pool.invokeAll(tasks, 2, TimeUnit.SECONDS); // wait for all, with a deadline
```

The tasks are lambdas for `Runnable` or `Callable`; why a lambda can be assigned to them: [lambdas and Stream API post](/en/posts/lambda-va-stream-api).
::::

::::deep[`ThreadPoolExecutor`: the real parameters, a 7-task demo, ThreadFactory]
`Executors.newXxx()` are just shortcuts; in production spell the parameters out and know the order tasks are handled.

```java
ThreadPoolExecutor pool = new ThreadPoolExecutor(
        2, 4,                                   // corePoolSize = 2, maximumPoolSize = 4
        30, TimeUnit.SECONDS,                   // non-core threads idle for 30s are destroyed
        new ArrayBlockingQueue<>(2),            // a BOUNDED queue
        named("report"),                        // ThreadFactory: named threads for logs/thread dumps
        new ThreadPoolExecutor.AbortPolicy());  // when full: throw RejectedExecutionException
```

| Step | Condition | What the pool does |
| --- | --- | --- |
| 1 | Fewer than `core` threads | Start a new thread, even if others are idle |
| 2 | `core` threads running | **Put it in the queue** |
| 3 | Queue **full** | Start extra threads, up to `max` |
| 4 | `max` threads and a full queue | Call the **rejection policy** |

Submitting 7 slow (300 ms) tasks to the pool above:

```text
task 1 -> threads=1, queued=0
task 2 -> threads=2, queued=0
task 3 -> threads=2, queued=1
task 4 -> threads=2, queued=2
task 5 -> threads=3, queued=2
task 6 -> threads=4, queued=2
task 7 -> rejected
```

Naming threads and catching exceptions for tasks submitted with `execute`:

```java
static ThreadFactory named(String prefix) {
    AtomicInteger n = new AtomicInteger();
    return r -> {
        Thread t = new Thread(r, prefix + "-" + n.incrementAndGet());
        t.setUncaughtExceptionHandler((th, ex) ->
                System.out.println("uncaught in " + th.getName() + ": " + ex.getMessage()));
        return t;
    };
}
```

:::pitfall[`ThreadPoolExecutor` only grows beyond `core` once the queue is full]{level=senior}
A pool only goes beyond `corePoolSize` when `queue.offer()` fails. An unbounded queue (`new LinkedBlockingQueue()` has a capacity of `Integer.MAX_VALUE`) is never full, so `maximumPoolSize` **never kicks in** and the rejection policy **never runs**.

That's exactly `Executors.newFixedThreadPool(n)` and `newSingleThreadExecutor()`: overload ends in a silent `OutOfMemoryError`.
:::

Submitting 200,000 tasks holding 1 KB each to `newFixedThreadPool(2)` pushed the heap to ~226 MB: no error, no back-pressure, ever-growing latency, and eventually an `OutOfMemoryError`. `newCachedThreadPool()` fails the other way: its `SynchronousQueue` holds nothing and `max = Integer.MAX_VALUE`, so a traffic spike creates thousands of threads.
::::

::::deep[Rejection policies and queue size]
| Policy | When the pool and queue are full | Use it when |
| --- | --- | --- |
| `AbortPolicy` (default) | Throws `RejectedExecutionException` | Clear failure: return 503/429, retry later |
| `CallerRunsPolicy` | The **submitting** thread runs it | Back-pressure: the submitter slows down |
| `DiscardPolicy` | Silently drops the new task | Almost never |
| `DiscardOldestPolicy` | Drops the oldest, submits the new one | Only the latest value matters (positions, prices) |

Size the queue from tolerable latency: 1,000 tasks, 50 ms each, 10 threads means the last task waits ~5 s; with a 1 s SLA, that queue is too long.

An unbounded queue only moves the failure elsewhere: latency grows without limit, then OOM, and when the pod dies every queued task (held only in RAM) is lost.

- **Abort**: fail fast; the caller decides (return 503, push to a durable message queue for later). The clearest option, easy to monitor.
- **CallerRuns**: free back-pressure, but the submitting thread may be an HTTP thread or an event loop (Netty, a Kafka consumer); making it run a heavy task can stall something more important.
- **Discard/DiscardOldest**: only when losing data is acceptable, and with a metric counting dropped tasks.
::::

::::deep[Exceptions in tasks: `submit`, `execute`, `@Async`]
:::pitfall[Exceptions in tasks passed to `submit()` are swallowed until someone calls `get()`]{level=mid}
`submit(...)` **stores the exception in the `Future`**: no log, no handler; unless something calls `future.get()`/`join()` or attaches `exceptionally`/`whenComplete`, the error vanishes.
:::

With `execute(runnable)`, an exception kills the worker thread (the pool replaces it) and reaches the `UncaughtExceptionHandler`, which by default prints the stack trace to stderr.

For fire-and-forget work use `execute`, or `try/catch` and log inside the task. A Spring `@Async` method returning `void` sends its errors to the `AsyncUncaughtExceptionHandler`.

Errors flowing through a `CompletableFuture` chain get wrapped in `CompletionException`, and an `@Async` method called from its own class runs synchronously: both are in [part 4: CompletableFuture](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).
::::

::::deep[Sizing a pool: formulas, Little's law, bulkheads]
| Kind of work | Formula | Example |
| --- | --- | --- |
| **CPU-bound** | `threads ≈ cores` (or +1) | More just adds context switches |
| **I/O-bound** | `threads ≈ cores × (1 + wait time / compute time)` | 8 cores, 90 ms waiting on the database, 10 ms computing: `8 × (1 + 9) = 80` |
| **Little's law** | `concurrent work = throughput × latency` | 400 requests/s × 0.25 s → about 100 in flight |
| **Downstream limits** | Never exceed the narrowest resource | 200 threads, a 20-connection HikariCP pool: 180 threads waiting |

Split pools by kind of work (**bulkheads**): one pool for payments, one for email; slow payments exhaust only their own pool.

- Little's law for estimating threads, connections and servers: [Back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope). Connection pools: [ORM and JPA](/en/posts/orm-va-jpa).
- "Measure again under real load" means a load test with targets from the SLO, watching p99 and pool saturation: [Performance testing](/en/posts/performance-test-load-stress-soak).
- Bulkheads are like watertight compartments in a ship. Spring's `@Scheduled` uses a single thread by default; see the [Cron jobs](/en/posts/cron-job) post.
- At millions of tasks per second, the queue itself becomes the bottleneck (`ArrayBlockingQueue` uses one `ReentrantLock` for both put and take). The LMAX Disruptor replaces it with a pre-allocated ring buffer, CAS and padding against false sharing.
::::

::::deep[Shutting a pool down properly, Spring and try-with-resources]
Pool threads are non-daemon, so a forgotten pool keeps the JVM alive; shut down with `shutdown()` → wait with a deadline → `shutdownNow()`.

```java
static void shutdownGracefully(ExecutorService pool) {
    pool.shutdown();                                   // stop accepting new tasks, queued ones still run
    try {
        if (!pool.awaitTermination(30, TimeUnit.SECONDS)) {
            List<Runnable> neverRan = pool.shutdownNow(); // interrupt running tasks, return the ones never started
            log.warn("{} tasks dropped on shutdown", neverRan.size());
            if (!pool.awaitTermination(10, TimeUnit.SECONDS)) {
                log.error("pool did not terminate");
            }
        }
    } catch (InterruptedException e) {
        pool.shutdownNow();
        Thread.currentThread().interrupt();
    }
}
```

| Call | Effect |
| --- | --- |
| `shutdown()` | No new tasks (further submissions are rejected); queued tasks still run |
| `shutdownNow()` | Interrupts running threads, returns tasks that never started; they only stop if they respect interruption ([part 1](/en/posts/thread-va-concurrency-co-ban), section 4) |

In Spring, the executor is a bean (`ThreadPoolTaskExecutor`), so it's shut down with the context. Set `spring.task.execution.shutdown.await-termination=true` and an `await-termination-period` so running tasks get time to finish during a deploy.

:::til[`ExecutorService` works with try-with-resources since Java 19]{level=mid}
Since Java 19, `ExecutorService` extends `AutoCloseable`. The default `close()` calls `shutdown()`, waits for all tasks (no timeout), and calls `shutdownNow()` if the waiting thread is interrupted. For short-lived work inside one method:

`try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) { ... }`

When the block exits, every task is done. Pools that live as long as the app still need `shutdown` + `awaitTermination` + `shutdownNow` with a timeout.
:::
::::

::::deep[Virtual threads: mechanism, a 10,000-task demo, Spring Boot]
JVM-managed threads, cheap enough to create millions; when one blocks on I/O, the JVM takes it off the OS thread, so plain blocking code serves huge numbers of connections. Final since Java 21 (JEP 444).

| | Platform thread | Virtual thread (JEP 444) |
| --- | --- | --- |
| Runs on | One **OS thread**, ~1 MB of stack | A few **carrier threads** (`ForkJoinPool`, one per core by default); stack on the heap, a few hundred bytes to a few KB |
| When blocking | Occupies its OS thread | The JVM **unmounts** it from the carrier and remounts it when I/O completes |

```java
import java.time.Duration;
import java.util.concurrent.*;
import java.util.stream.IntStream;

public class VirtualThreads {
    static int callRemote(int i) {
        try { Thread.sleep(Duration.ofSeconds(1)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return i;
    }

    static long run(ExecutorService executor, int tasks) throws Exception {
        long start = System.nanoTime();
        try (executor) {
            var futures = IntStream.range(0, tasks).mapToObj(i -> executor.submit(() -> callRemote(i))).toList();
            for (var f : futures) f.get();
        }
        return Duration.ofNanos(System.nanoTime() - start).toMillis();
    }

    public static void main(String[] args) throws Exception {
        int tasks = 10_000;
        System.out.println("platform pool(200): " + run(Executors.newFixedThreadPool(200), tasks) + " ms");
        System.out.println("virtual per task : " + run(Executors.newVirtualThreadPerTaskExecutor(), tasks) + " ms");
    }
}
// platform pool(200): 50210 ms
// virtual per task : 1050 ms
```

10,000 tasks each waiting 1 second: 200 threads need 50 rounds (50 s), virtual threads finish in ~1 s. They raise **throughput** for work that waits, don't lower **latency**, and don't help CPU-bound work.

- The OS handles a few thousand platform threads. Blocking calls that unmount: sleep, socket, `BlockingQueue`, `ReentrantLock`, and since JDK 24 `synchronized` too; when the I/O completes, it's mounted on some carrier.
- A thread waiting 100 ms on the database used to occupy its OS thread, so people moved to reactive code (WebFlux), paying with code that's harder to read and debug.
- On unmount, the stack is parked on the heap. Under the hood, the socket is registered with a poller that uses epoll on Linux: [I/O models: blocking, non-blocking, epoll and file descriptors](/en/posts/io-model-epoll-va-file-descriptor).
- Create them with `Thread.ofVirtual().start(r)`, `Thread.startVirtualThread(r)` or `Executors.newVirtualThreadPerTaskExecutor()`. In Spring Boot 3.2+ (and Boot 4), `spring.threads.virtual.enabled=true` makes Tomcat and `@Async` use virtual threads.
- Other Java 17–25 changes (records, sealed types, pattern matching, `javax` → `jakarta`): [Java 17, 21 and 25 post](/en/posts/java-17-21-record-sealed-pattern-matching).
- **Structured concurrency** (`StructuredTaskScope`) is still a preview: fifth preview in JDK 25 (JEP 505), sixth in JDK 26, seventh in JDK 27. Using it in production means `--enable-preview` and accepting API changes.

:::tradeoff[Platform thread pools vs virtual threads]{level=senior}
| | Platform thread pool | Virtual threads |
| --- | --- | --- |
| Count | Tens to hundreds; the pool is a natural **concurrency limit** | One thread per task |
| Fits | **CPU-bound** (sized to cores), I/O inside `synchronized` if still on Java 21–23, long blocking native/JNI calls | **I/O-bound, high concurrency** (databases/HTTP, fan-out), readable blocking code instead of reactive |

- **Don't pool virtual threads**; **limit concurrency with a `Semaphore`**, or 10,000 virtual threads will all hit a database with 20 connections.
- **Go easy on heavy `ThreadLocal`s**: a million threads means a million caches; use `ScopedValue` (final in Java 25, JEP 506).
:::

A fixed-size pool of virtual threads throws away the whole benefit. Without a `Semaphore` you can also blow through an external API's rate limit. Why the HikariCP connection count still follows Little's Law and `connectionTimeout` becomes the back-pressure point with virtual threads: see [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp).
::::

::::deep[Pinning: JDK 21–23, JEP 491 in JDK 24, and what still pins]
A virtual thread is **pinned** when it blocks but can't unmount; each pin holds a carrier, and there are only as many carriers as cores.

```java
static void blockingCallInsideSynchronized() {
    Object perTaskMonitor = new Object();
    synchronized (perTaskMonitor) {          // Java 21-23: the virtual thread is pinned to its carrier
        try { Thread.sleep(Duration.ofMillis(100)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}

static void blockingCallInsideReentrantLock() {
    ReentrantLock lock = new ReentrantLock();
    lock.lock();
    try {
        try { Thread.sleep(Duration.ofMillis(100)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    } finally {
        lock.unlock();
    }
}
// 1,000 virtual threads, 10-core machine, JDK 21:
// synchronized  : 10394 ms   (only 10 run at once: 100 rounds x 100 ms)
// ReentrantLock : 108 ms
```

Each task has its **own** monitor, no contention, yet on JDK 21 `synchronized` is almost 100 times slower because the 10 carriers are pinned. The similar lab (1,000 calls blocking 100 ms inside `synchronized`) takes only 128 ms on JDK 25.

:::til[Java 24 removes pinning for `synchronized` (JEP 491)]{level=senior}
Since **Java 24** (JEP 491), a virtual thread releases its carrier when it blocks inside `synchronized`, while waiting to acquire a monitor, and in `Object.wait()`. In production, run the **Java 25** LTS rather than 21; on 24+ there's no need to "replace every `synchronized` with `ReentrantLock`", pick `ReentrantLock` only for `tryLock`, timeouts or `Condition`s.
:::

What still pins after JEP 491:

- A native method or the Foreign Function & Memory API calls back into Java code that blocks.
- Blocking inside a class initializer (a `static` block), or waiting for another thread to finish running one.
- On Java 21–23, many libraries (JDBC drivers, HTTP clients, connection pools) block inside `synchronized`, so an app with virtual threads could stall.

Finding pinning: on JDK 21–23 run with `-Djdk.tracePinnedThreads=short` to have the JVM print where pinning happens (`reason:MONITOR` plus the line of code). JDK 24 removed that property, and setting it has no effect; use the JFR event `jdk.VirtualThreadPinned`, which now records the reason and the carrier thread.
::::

::::deep[ThreadLocal: a data-leak demo, ThreadLocalMap, lost context]
`ThreadLocal<T>` gives each thread its own copy; pool threads don't die, so a value not `remove()`d carries over to the next task on that thread. Frameworks use it heavily: `SecurityContextHolder`, `TransactionSynchronizationManager`, the logging MDC (trace id).

```java
import java.util.concurrent.*;

public class ThreadLocalLeak {
    static final ThreadLocal<String> CURRENT_USER = new ThreadLocal<>();

    static void handle(String user) {
        if (user != null) CURRENT_USER.set(user);       // anonymous requests don't set it
        System.out.println("request by " + user + " -> audit as " + CURRENT_USER.get());
    }

    static void handleSafely(String user) {
        try {
            if (user != null) CURRENT_USER.set(user);
            System.out.println("request by " + user + " -> audit as " + CURRENT_USER.get());
        } finally {
            CURRENT_USER.remove();
        }
    }

    public static void main(String[] args) throws Exception {
        try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
            pool.submit(() -> handle("alice")).get();
            pool.submit(() -> handle(null)).get();      // the reused thread still carries "alice"
            System.out.println("--- with remove() ---");
            pool.submit(() -> handleSafely("bob")).get();
            pool.submit(() -> handleSafely(null)).get();
        }
    }
}
// request by alice -> audit as alice
// request by null -> audit as alice      <- the anonymous request is audited as alice
// --- with remove() ---
// request by bob -> audit as bob
// request by null -> audit as null
```

:::pitfall[A `ThreadLocal` without `remove()` in a thread pool leaks data between requests]{level=senior}
Damage: **wrong data / security** (the next request reads the previous request's user, tenant or trace id) and **memory leaks**. Rule: wherever you `set`, `remove()` in a `finally` right there.
:::

- `ThreadLocalMap` holds keys as weak references but **values as strong references**; pool threads live as long as the app, so the value (sometimes a whole cache) is never collected. In old app servers the value pinned the webapp's classloader, and a few redeploys exhausted Metaspace.
- When handing MDC/SecurityContext to another executor, use Spring's `TaskDecorator` to copy the context in and clean up after the task.
- A new thread does **not** inherit the ThreadLocals of the thread that created it.

The flip side is context that gets **lost** when work hops threads: the MDC trace id and OpenTelemetry's current span live in a `ThreadLocal`, so a task handed to a hand-made executor logs without a trace id and creates spans with no parent. The "where context gets lost" section of [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry) lists those places (`ExecutorService`, `CompletableFuture.supplyAsync`, `@Async`, message brokers, jobs reading an outbox) and how to carry the context along with `Context.current().wrap(...)` or `Context.taskWrapping(executor)`.
::::

## 5. Working with AI

**Key idea:** AI-written executors work in the demo; what you must check yourself is the limits, the queue, the shutdown path and the context that travels with each task.

**Give to AI:** a load test measuring wall time and `getPeakThreadCount()`, a `ThreadPoolExecutor` config derived from numbers you supply, a summary of a long thread dump or JFR recording as "which pool is full, which thread waits on what".

**Check yourself in AI-written code:**

- [ ] No `Executors.newFixedThreadPool` or `newCachedThreadPool` in production code; queues are bounded.
- [ ] The rejection policy is a deliberate choice, with a metric or log on rejection.
- [ ] Every `submit()` has someone reading the `Future`, or a `try/catch` + log inside the task.
- [ ] Hand-made pools get shut down: a Spring bean, try-with-resources, or `shutdown()` + a bounded `awaitTermination`.
- [ ] Virtual threads aren't pooled; a `Semaphore` or the connection pool caps access to downstream resources.
- [ ] Every `ThreadLocal.set` has a `remove()` in `finally`; MDC and trace context are carried to other executors.
- [ ] The JDK version is stated: advice about `synchronized` differs between JDK 21 and JDK 24+.

**Sample prompt:**

```text
The service runs JDK 25, 8 cores, HikariCP with 30 connections. Below is every place that creates an executor.
1. For each executor: thread count, queue size, rejection policy, who shuts it down.
2. Point out any executor with an unbounded queue or more threads than 30 connections.
3. Find submit() calls whose Future nobody reads and ThreadLocal.set without remove().
4. Propose a new configuration with the arithmetic (Little's law); don't change code until I agree.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: review what AI wrote, choose between two designs, read an incident.

### Exercise 1: Review an AI-written price fetcher

100 product ids, `fetchPrice(id)` takes 100–300 ms, sometimes fails, rarely hangs. The supplier allows at most 10 concurrent requests; the whole batch must finish in 4 seconds and report failures too. AI wrote the version below, described as "safe because the machine only has 10 cores". Find the bugs and rewrite it.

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

::::deep[Solution to Exercise 1: virtual threads + Semaphore + invokeAll with a timeout]
Three bugs. Core count doesn't limit virtual threads: all 100 requests fire at once. There's no deadline, so one hanging request hangs the batch. One `get()` throwing loses every result.

```java
record Result(Map<Integer, Long> prices, Map<Integer, String> failures) {}

static Result fetchAll(List<Integer> ids, int maxConcurrent, long timeoutMs) throws InterruptedException {
    Semaphore permits = new Semaphore(maxConcurrent);
    List<Callable<Long>> tasks = ids.stream().<Callable<Long>>map(id -> () -> {
        permits.acquire();
        try {
            return fetchPrice(id);
        } finally {
            permits.release();
        }
    }).toList();

    Map<Integer, Long> prices = new TreeMap<>();
    Map<Integer, String> failures = new TreeMap<>();
    try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
        // invokeAll with a timeout: when time is up, unfinished tasks are cancel(true)-ed
        List<Future<Long>> futures = executor.invokeAll(tasks, timeoutMs, TimeUnit.MILLISECONDS);
        for (int i = 0; i < ids.size(); i++) {
            Future<Long> f = futures.get(i);
            switch (f.state()) {                                          // Java 19+
                case SUCCESS -> prices.put(ids.get(i), f.resultNow());
                case FAILED -> failures.put(ids.get(i), f.exceptionNow().getMessage());
                case CANCELLED -> failures.put(ids.get(i), "timeout");
                case RUNNING -> throw new AssertionError("invokeAll returns only finished futures");
            }
        }
    }
    return new Result(prices, failures);
}
// ok=94 failed=6 maxInFlight=10 took=4006 ms
// {17=supplier error for 17, 34=supplier error for 34, 42=timeout, 51=..., 68=..., 85=...}
```

- One virtual thread per request; `Semaphore(10)` is the real concurrency limit (measured peak: 10 requests in flight).
- `invokeAll` with a timeout returns when every task is done or the deadline passes; unfinished tasks are `cancel(true)`-ed, so their threads get interrupted and leave `sleep`.
- `Future.state()`, `resultNow()` and `exceptionNow()` (Java 19) classify results without try/catch. One failure doesn't spoil the batch.
- With platform threads, use `Executors.newFixedThreadPool(10)` and drop the semaphore, because then the pool size is the limit.
::::

### Exercise 2: Choose between two designs

A service runs on an 8-core machine. (a) An image-resizing job, purely CPU. (b) Each request spends 40 ms waiting on the database and 10 ms of CPU; HikariCP has 30 connections. AI proposes: **A** one 200-thread platform pool for both; **B** a dedicated pool for (a) and virtual threads for (b). Choose, give the thread counts, and say what would change your choice.

::::deep[Solution to Exercise 2]
- Choose **B**: separate the two kinds of work (bulkheads) so the resize job can't take request capacity.
- (a) CPU-bound: 8 threads (or 9). More only adds context switching.
- (b) By the formula: `8 × (1 + 40/10) = 40` threads. But there are only 30 connections, so thread 31 onwards just waits; with a platform pool use about 30 threads for the database work and a bounded queue. With virtual threads, use `Semaphore(30)` or rely on Hikari's `connectionTimeout` as the stop. Measure under real load (CPU, connection wait time in Hikari's metrics, p99 latency). Going higher means growing the connection pool, which is limited on the database side too.
- The choice changes if you're still on JDK 21–23 with a driver that blocks inside `synchronized` (virtual threads get pinned; keep a platform pool), or if (b) is actually CPU-heavy.
::::

### Exercise 3: Read an incident

JDK 21 service, 10-core machine, `spring.threads.virtual.enabled=true` just switched on. Throughput drops from 1,200 to 90 requests/s, CPU at 5%. JFR shows thousands of `jdk.VirtualThreadPinned` events, with stack traces stopping inside `synchronized` in an old JDBC driver. Diagnose, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Pinning**: the driver blocks on I/O inside `synchronized`, so each virtual thread holds one of the 10 carriers and only 10 requests run at once despite thousands of virtual threads.
- 15 minutes: turn the flag back off (`spring.threads.virtual.enabled=false`) so Tomcat goes back to a platform pool, and keep the JFR recording as evidence.
- Root fix: move to JDK 25 (JEP 491 shipped in 24) or a driver version without `synchronized` around I/O; rerun the load test and check that `jdk.VirtualThreadPinned` only shows native cases.
::::

## Remember

- [ ] Walk through the 4 steps `ThreadPoolExecutor` takes for a task, and why `newFixedThreadPool` never rejects.
- [ ] Know when to pick `AbortPolicy` vs `CallerRunsPolicy`, and how to size a queue from the SLA.
- [ ] Size a pool for CPU-bound and I/O-bound work, and name the downstream resource that caps it.
- [ ] Shutdown: `shutdown()` → `awaitTermination` with a deadline → `shutdownNow()`.
- [ ] Virtual threads raise throughput, not latency; don't pool them; know where pinning still happens since JDK 24.
- [ ] `ThreadLocal` in a pool: wherever you `set`, `remove()` in a `finally` right there.
- [ ] Review AI-written executor code with the checklist in section 5, and ask which JDK it runs on.

## References

- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [JEP 505: Structured Concurrency (Fifth Preview)](https://openjdk.org/jeps/505), [JEP 525](https://openjdk.org/jeps/525), [JEP 533](https://openjdk.org/jeps/533)
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506)
- [Spring Boot: Common Application Properties](https://docs.spring.io/spring-boot/appendix/application-properties/index.html): `spring.threads.virtual.enabled`
- [JDK 27 (OpenJDK)](https://openjdk.org/projects/jdk/27/): structured concurrency, seventh preview

## Useful phrases for interviews

- "I never use `Executors.newFixedThreadPool` in production because its queue is unbounded; I'd rather reject work visibly than run out of memory silently."
- "The pool only grows past its core size once the queue is full, which surprises a lot of people."
- "Virtual threads improve throughput for I/O-bound work, not latency, and you limit concurrency with a semaphore instead of a pool."
- "Anything we put in a `ThreadLocal` gets removed in a `finally` block, because pool threads are reused across requests."
- "I size an I/O-bound pool from the wait-to-compute ratio, then cap it by the narrowest resource downstream, usually the connection pool."
- "With `submit`, an exception sits inside the Future until somebody calls `get`, so fire-and-forget tasks use `execute` or log inside the task."
- "On shutdown we call `shutdown`, wait with a timeout, and only then fall back to `shutdownNow`."
- "On Java 21 to 23, blocking inside `synchronized` pins a virtual thread to its carrier; Java 24 fixed that."
