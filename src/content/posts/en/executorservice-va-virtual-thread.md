---
title: "ExecutorService, thread pools and virtual threads in Java"
description: "How ThreadPoolExecutor really works, bounded queues and rejection policies, sizing a pool, shutting it down properly, Java 21 virtual threads, pinning and ThreadLocal leaks."
date: 2026-11-17
area: concurrency
level: senior
kind: concept
series: backend-fundamentals
tags: [executorservice, thread-pool, rejection-policy, virtual-threads, threadlocal]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · [2. Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock) · **3. ExecutorService and virtual threads**

Production code rarely calls `new Thread()` itself. Tomcat, `@Async`, `@Scheduled` and Kafka consumers all run on **thread pools**, and most thread-related production incidents (an OOM from a queue that kept growing, an app that won't shut down, user A seeing user B's data) come down to how pools are configured and used.

This part covers `ExecutorService` and the real parameters of `ThreadPoolExecutor`, rejection policies, sizing a pool, shutting it down properly, Java 21 virtual threads (and pinning), and `ThreadLocal` leaks. Read [part 1](/en/posts/thread-va-concurrency-co-ban) (interruption) and [part 2](/en/posts/race-condition-volatile-deadlock) (race conditions, happens-before) first. Every demo was run on JDK 21.

## 1. ExecutorService and thread pools

Creating a `new Thread()` per task has three problems: creating and destroying OS threads is expensive (~1 MB of stack, system calls), there's no limit (10,000 requests = 10,000 threads = out of memory or past the OS limit), and there's no central place to manage them (naming, error handling, clean shutdown). A **thread pool** keeps a set of threads plus a **queue** of tasks; `ExecutorService` is the interface you use to submit tasks and manage the pool's lifecycle.

```java
ExecutorService pool = ...;
pool.execute(runnable);                 // fire and forget
Future<T> f = pool.submit(callable);    // get the result through a Future
List<Future<T>> all = pool.invokeAll(tasks, 2, TimeUnit.SECONDS); // wait for all, with a deadline
```

### `ThreadPoolExecutor`: the real parameters

The `Executors.newXxx()` factories are just shortcuts that build a `ThreadPoolExecutor` with default settings. In production, spell them out:

```java
ThreadPoolExecutor pool = new ThreadPoolExecutor(
        2, 4,                                   // corePoolSize = 2, maximumPoolSize = 4
        30, TimeUnit.SECONDS,                   // non-core threads idle for 30s are removed
        new ArrayBlockingQueue<>(2),            // a BOUNDED queue
        named("report"),                        // ThreadFactory: name threads for logs and thread dumps
        new ThreadPoolExecutor.AbortPolicy());  // when full: throw RejectedExecutionException
```

What happens when you submit a task (this is the part most people get wrong):

1. Fewer than `core` threads → start a new thread for the task, even if other threads are idle.
2. `core` threads running → **put it in the queue**.
3. Queue **full** → start extra threads, up to `max`.
4. `max` threads and a full queue → call the **rejection policy**.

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

The thread factory that names threads and catches exceptions from tasks submitted with `execute`:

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
Many people think a pool "scales from core up to max when it gets busy". In reality it only goes beyond `corePoolSize` when `queue.offer()` fails, i.e. when the queue is **full**. With an unbounded queue (`new LinkedBlockingQueue()` has a capacity of `Integer.MAX_VALUE`), the queue is never full, so `maximumPoolSize` **never kicks in** and the rejection policy **never runs**.

That is exactly how `Executors.newFixedThreadPool(n)` and `newSingleThreadExecutor()` are configured. When tasks arrive faster than they're processed, the queue grows silently: submitting 200,000 tasks holding 1 KB each to `newFixedThreadPool(2)` pushed the heap to ~226 MB with no error, no back-pressure, ever-growing latency for new tasks, and eventually an `OutOfMemoryError`. `newCachedThreadPool()` fails the other way: its `SynchronousQueue` holds nothing and `max = Integer.MAX_VALUE`, so a traffic spike creates thousands of threads. In production, build your own `ThreadPoolExecutor` with a bounded queue, a deliberately chosen rejection policy and named threads.
:::

### Rejection policies

| Policy | When the pool and queue are full | Use it when |
| --- | --- | --- |
| `AbortPolicy` (default) | Throws `RejectedExecutionException` to the submitter | You want a clear failure: return 503/429, record it for a retry |
| `CallerRunsPolicy` | The **submitting** thread runs the task itself | You want natural back-pressure: the submitter slows down, so it submits less |
| `DiscardPolicy` | Silently drops the new task | Almost never; work disappears and nobody knows |
| `DiscardOldestPolicy` | Drops the oldest queued task and resubmits the new one | Only the latest value matters (position updates, prices) |

:::tradeoff[Bounded queues and choosing a rejection policy]{level=senior}
An unbounded queue looks "safe" because it never rejects anything, but it only moves the failure somewhere else: latency grows without limit, then OOM, and when the pod dies every queued task (held only in RAM) is lost. A bounded queue forces you to answer "what do we do when overloaded?":

- **Abort**: fail fast; the caller gets an error and decides (return 503, push to a durable message queue for later). The clearest option and easy to monitor.
- **CallerRuns**: free back-pressure, but the submitting thread may be an HTTP request thread or an event loop (Netty, a Kafka consumer); making it run a heavy task can stall something more important.
- **Discard/DiscardOldest**: only when losing data is acceptable, and only with a metric counting dropped tasks.

Size the queue from the latency you can tolerate: with a 1,000-task queue, 50 ms per task and 10 threads, the last task waits ~5 s. If your SLA is 1 s, that queue is too long.
:::

:::pitfall[Exceptions in tasks passed to `submit()` are swallowed until someone calls `get()`]{level=mid}
With `execute(runnable)`, an exception escaping the task kills the worker thread (the pool replaces it) and reaches the `UncaughtExceptionHandler`, which by default prints the stack trace to stderr. With `submit(...)`, the exception is **caught and stored in the `Future`**: no log, no handler. If nobody calls `future.get()` (very common with fire-and-forget work that happened to use `submit`), the error vanishes completely.

What to do: for fire-and-forget work use `execute`, or `try/catch` and log inside the task; if you use `submit`/`CompletableFuture`, make sure something calls `get()`/`join()` or attaches `exceptionally`/`whenComplete`. A Spring `@Async` method returning `void` sends its errors to the `AsyncUncaughtExceptionHandler`.
:::

### Sizing a pool

There's no single right number, but there are formulas to start from and then measure:

- **CPU-bound**: `threads ≈ cores` (or +1). More just adds context switches.
- **I/O-bound**: `threads ≈ cores × (1 + wait time / compute time)`. Example: 8 cores, each task waits 90 ms on the database and computes for 10 ms: `8 × (1 + 9) = 80`.
- **Little's law**: `concurrent work = throughput × latency`. For 400 requests/s at 0.25 s each, you need about 100 in flight.
- **Downstream limits**: 200 threads calling the database through a 20-connection HikariCP pool means 180 threads waiting for a connection. The useful thread count is capped by the narrowest resource behind it (see [ORM and JPA](/en/posts/orm-va-jpa) for connection pools).

Split pools by kind of work (**bulkheads**): one pool for payment calls, one for sending email. When payments get slow they exhaust only their own pool instead of dragging email and every other request down with them. Spring's `@Scheduled` uses a single thread by default; see the [Cron jobs](/en/posts/cron-job) post.

### Shutting a pool down properly

Pool threads are **non-daemon**, so if you forget to shut a pool down the JVM can't exit (main is done, but the process stays alive). When the app stops, give running tasks a chance to finish, but don't wait forever:

```java
static void shutdownGracefully(ExecutorService pool) {
    pool.shutdown();                                   // stop accepting new tasks; queued ones still run
    try {
        if (!pool.awaitTermination(30, TimeUnit.SECONDS)) {
            List<Runnable> neverRan = pool.shutdownNow(); // interrupt running tasks, return the ones that never ran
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

- `shutdown()`: no new tasks (further submissions get rejected); queued tasks still run.
- `shutdownNow()`: interrupts running threads and returns the tasks that never started. Tasks only really stop if they respect interruption (see [part 1](/en/posts/thread-va-concurrency-co-ban), section 4).
- In Spring, the executor is a bean (`ThreadPoolTaskExecutor`), so it's shut down with the context; set `spring.task.execution.shutdown.await-termination=true` and an `await-termination-period` so running tasks get time to finish during a deploy.

:::til[`ExecutorService` works with try-with-resources since Java 19]{level=mid}
Since Java 19, `ExecutorService` extends `AutoCloseable`. The default `close()` calls `shutdown()`, waits for all tasks to finish (with no timeout), and if the waiting thread is interrupted it calls `shutdownNow()`. So for short-lived work inside one method you can write:

`try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) { ... }`

When the block exits, every task is done and you can't forget to shut the pool down. For pools that live as long as the app, you still need a shutdown strategy with a timeout: `shutdown` + `awaitTermination` + `shutdownNow`.
:::

## 2. Virtual threads (Java 21)

A traditional thread (**platform thread**) is a thin wrapper around an **OS thread**: ~1 MB of stack, slow to create, and the OS can only handle a few thousand of them. In a thread-per-request server, a thread waiting 100 ms on the database keeps that OS thread occupied doing nothing. That's why people moved to reactive code (WebFlux) to serve many connections, at the cost of code that's harder to read and debug.

A **virtual thread** (JEP 444, final in Java 21) is a thread managed by the **JVM**. It's very light (its stack lives on the heap and starts at a few hundred bytes to a few KB). The JVM runs virtual threads on a small set of **carrier threads** (a `ForkJoinPool` with one thread per core by default). When a virtual thread blocks (sleep, socket, `BlockingQueue`, `ReentrantLock`), the JVM **unmounts** it from its carrier, parks its stack on the heap, and lets the carrier run another virtual thread. When the I/O completes, it's mounted on some carrier and continues. You keep writing plain, sequential, blocking code. (Under the hood, a virtual thread's socket is registered with a poller that uses epoll on Linux; see [I/O models: blocking, non-blocking, epoll and file descriptors](/en/posts/io-model-epoll-va-file-descriptor).)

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

10,000 tasks that each wait 1 second on I/O: a pool of 200 platform threads needs 50 rounds (50 s); 10,000 virtual threads all wait at once and finish in ~1 s. To create virtual threads: `Thread.ofVirtual().start(r)`, `Thread.startVirtualThread(r)`, or `Executors.newVirtualThreadPerTaskExecutor()`. In Spring Boot 3.2+, `spring.threads.virtual.enabled=true` makes Tomcat and `@Async` use virtual threads.

Virtual threads do **not** make code run faster. They raise **throughput** for work that waits a lot, they don't lower the **latency** of each task, and they don't help CPU-bound work (you still have the same number of cores).

:::tradeoff[Platform thread pools vs virtual threads]{level=senior}
- **Platform thread pool**: a limited number of threads (tens to hundreds); the pool both reuses threads and acts as a natural **concurrency limit**. Fits **CPU-bound** work (size it to the core count), code that does I/O inside `synchronized` on Java 21–23, and native/JNI-heavy code.
- **Virtual threads**: one thread per task, millions are fine. Fits **I/O-bound work with high concurrency** (servers calling databases and HTTP services, fan-out to many services), and keeps readable blocking code instead of reactive pipelines.

What you have to unlearn with virtual threads:
- **Don't pool them.** They're cheap; create one per task. A fixed-size pool of virtual threads throws away the whole benefit.
- **Limit concurrency with a `Semaphore`**, not with pool size. With no pool holding them back, 10,000 virtual threads will all hit a database that has 20 connections, or blow through an external API's rate limit.
- **Go easy on heavy `ThreadLocal`s**: a million threads with a per-thread cache means a million caches. `ScopedValue` (final in Java 25) is the alternative for passing context.
:::

### Pinning

A virtual thread gets **pinned** to its carrier (it can't unmount when it blocks) in two cases: while running inside a `synchronized` block (Java 21–23), or while inside a native/JNI frame. While pinned, every blocking call holds a carrier hostage, and there are only as many carriers as cores:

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
// synchronized  : 10394 ms   (only 10 at a time: 100 rounds x 100 ms)
// ReentrantLock : 108 ms
```

Each task uses its **own** monitor, so there's no contention at all, and yet the `synchronized` version is almost 100 times slower, purely because the 10 carriers are pinned. On JDK 21–23, run with `-Djdk.tracePinnedThreads=short` to have the JVM print where pinning happens (`reason:MONITOR` plus the line of code), or enable the JFR event `jdk.VirtualThreadPinned`. The fix: replace `synchronized` around I/O with `ReentrantLock`, or upgrade the JDK.

:::til[Java 24 removes pinning for `synchronized` (JEP 491)]{level=senior}
On Java 21–23, a virtual thread that blocks inside a `synchronized` block is pinned to its carrier thread; many libraries (JDBC drivers, HTTP clients, connection pools) use `synchronized`, so an app with virtual threads enabled could stall once the few carriers were pinned. Since **Java 24** (JEP 491), a virtual thread can release its carrier when it blocks or calls `wait()` inside `synchronized`, so the advice "replace every `synchronized` with `ReentrantLock`" is no longer needed. Pinning still happens through native/JNI code (and a few rare cases such as class initializers). If you're serious about virtual threads in production, run on the **Java 25** LTS rather than 21. The `jdk.tracePinnedThreads` flag was also removed in 24; use the JFR event `jdk.VirtualThreadPinned`.
:::

## 3. ThreadLocal and leaks in thread pools

`ThreadLocal<T>` gives each thread its own copy of a value. Frameworks use it heavily: `SecurityContextHolder` (the logged-in user), `TransactionSynchronizationManager` (the current transaction), the logging MDC (trace id). The problem: in a pool, a thread **doesn't die** when its task finishes, so the old value is still there when the next task runs on that same thread.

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
// request by null -> audit as alice      <- an anonymous request audited as alice
// --- with remove() ---
// request by bob -> audit as bob
// request by null -> audit as null
```

:::pitfall[A `ThreadLocal` without `remove()` in a thread pool leaks data between requests]{level=senior}
Pool threads are reused for other tasks, so a `ThreadLocal` value that was `set` but never removed "survives" into the next task. Two kinds of damage:
- **Wrong data / security**: the next request reads the previous request's user, tenant or trace id (an anonymous request gets audited under someone else's name).
- **Memory leaks**: `ThreadLocalMap` holds keys as weak references but **values as strong references**; pool threads live as long as the app, so the value (sometimes a whole cache) is never collected. In old app servers the value pinned the webapp's classloader, and a few redeploys exhausted Metaspace.

Rule: wherever you `set`, `remove()` in a `finally` right there. When you hand MDC/SecurityContext over to another executor, use Spring's `TaskDecorator` to copy the context in and clean it up after the task. A new thread does **not** inherit the ThreadLocals of the thread that created it.
:::

The flip side is context that gets **lost** when work hops to another thread: the trace id in the MDC and OpenTelemetry's current span both live in a `ThreadLocal`, so a task handed to a hand-made executor logs without a trace id and creates spans with no parent. The "where context gets lost" section of [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry) lists those places (`ExecutorService`, `CompletableFuture.supplyAsync`, `@Async`, message brokers, jobs reading an outbox) and how to carry the context along with `Context.current().wrap(...)` or `Context.taskWrapping(executor)`.

## Exercises

### Exercise 1: Fetching prices in parallel with a limit and a deadline

The task: you have 100 product ids and a `fetchPrice(id)` function that calls a supplier API, takes 100–300 ms, sometimes fails, and very rarely hangs. The supplier allows at most 10 concurrent requests. Fetch prices for all 100 ids, the whole batch must finish within 4 seconds, and return the successes plus the failures (with a reason).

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
        // invokeAll with a timeout: unfinished tasks are cancel(true)-ed when time runs out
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

Why it works: one virtual thread per request, and `Semaphore(10)` is the real concurrency limit (measured peak: 10 requests in flight). `invokeAll` with a timeout returns when every task is done or the deadline passes; unfinished tasks are `cancel(true)`-ed, so their threads get interrupted and leave `sleep`. `Future.state()`, `resultNow()` and `exceptionNow()` (Java 19) let you classify results without try/catch. One failure doesn't spoil the batch. With platform threads instead, use `Executors.newFixedThreadPool(10)` and drop the semaphore, because then the pool size is the limit.

### Exercise 2: Sizing a pool

The task: a service runs on an 8-core machine. (a) An image-resizing job, purely CPU. (b) Each request spends 40 ms waiting on the database and 10 ms of CPU; HikariCP has 30 connections. Pick the thread counts.

Solution:
- (a) CPU-bound: 8 threads (or 9). More only adds context switching.
- (b) By the formula: `8 × (1 + 40/10) = 40` threads. But there are only 30 connections, so thread 31 onwards just waits for a connection; use about 30 threads for the database work, a bounded queue, and measure under real load (CPU, connection wait time in Hikari's metrics, p99 latency). Going higher means growing the connection pool, which is limited on the database side too.

## Interview questions

### Junior

:::interview[Why use a thread pool instead of `new Thread()` per task?]{level=junior}
Creating and destroying OS threads is expensive (about 1 MB of stack, system calls), and there's no limit: a traffic spike creates threads until memory runs out. A pool reuses a fixed set of threads, has a queue and explicit limits, and is the one place to name threads, catch errors and shut down cleanly. Virtual threads (Java 21) are the exception: they're cheap, so you don't pool them and you cap concurrency with a `Semaphore` instead.
:::

### Mid

:::interview[How do `execute()` and `submit()` behave when the task throws?]{level=mid}
`execute(Runnable)` returns nothing; the exception kills the worker thread, goes to the `UncaughtExceptionHandler` (stderr by default), and the pool creates a replacement thread. `submit(...)` returns a `Future`; the exception is stored in it and only surfaces when you call `get()` (as an `ExecutionException`). If nobody calls `get()`, the error is lost.
:::

:::interview[How do you choose the size of a thread pool?]{level=mid}
CPU-bound: roughly the number of cores. I/O-bound: cores × (1 + wait time / compute time), or Little's law (concurrency = throughput × latency). Then cap it by downstream resources (database connection pool, API rate limits) and measure under real load. Split pools by kind of work (bulkheads) so one slow dependency doesn't take the whole app down.
:::

:::interview[What's the difference between `shutdown()` and `shutdownNow()`?]{level=mid}
`shutdown()` stops accepting new tasks but lets running and queued tasks finish. `shutdownNow()` interrupts running threads and returns the tasks that never started; those tasks only really stop if they respect interruption. Neither one waits; for that you call `awaitTermination(timeout)`. The standard pattern: `shutdown()`, wait with a deadline, and if that expires, `shutdownNow()` and wait a little longer.
:::

### Senior

:::interview[Why shouldn't you use `Executors.newFixedThreadPool` or `newCachedThreadPool` in production?]{level=senior}
`newFixedThreadPool` and `newSingleThreadExecutor` use an unbounded `LinkedBlockingQueue`: under overload the queue grows until OOM, there's no back-pressure, and `maximumPoolSize` and the rejection policy never take effect (the pool only grows past core when the queue is full). `newCachedThreadPool` has a max of `Integer.MAX_VALUE`, so a spike spawns thousands of threads. Build your own `ThreadPoolExecutor` with a bounded queue, a deliberate rejection policy (Abort to fail fast, CallerRuns for back-pressure), a naming ThreadFactory, and metrics for queue size and rejected tasks.
:::

:::interview[What do virtual threads help with, what don't they help with, and what are the traps?]{level=senior}
They raise throughput for I/O-bound work with high concurrency while keeping sequential blocking code: the JVM unmounts a virtual thread from its carrier when it blocks. They don't help CPU-bound work and don't reduce per-request latency. Traps: pinning when blocking inside `synchronized` (Java 21–23, fixed in 24 by JEP 491) or native code; never pool them, and limit concurrency with a `Semaphore` so you don't overwhelm the database or downstream APIs; heavy `ThreadLocal`s multiply with the thread count, so consider `ScopedValue`.
:::

:::interview[How does `ThreadLocal` cause leaks in a thread pool?]{level=senior}
Pool threads are reused, so a value that was `set` and never removed carries over to the next task: wrong data (the next request sees the previous request's user or tenant) and memory leaks (the value is a strong reference in the `ThreadLocalMap` of a thread that lives forever; in app servers it can also pin a classloader). Always `remove()` in `finally`; when passing context (MDC, SecurityContext) to another executor, use a `TaskDecorator` to copy it in and clean up afterwards.
:::

## Useful phrases for interviews

- "I never use `Executors.newFixedThreadPool` in production because its queue is unbounded; I'd rather reject work visibly than run out of memory silently."
- "The pool only grows past its core size once the queue is full, which surprises a lot of people."
- "Virtual threads improve throughput for I/O-bound work, not latency, and you limit concurrency with a semaphore instead of a pool."
- "Anything we put in a `ThreadLocal` gets removed in a `finally` block, because pool threads are reused across requests."
- "I size an I/O-bound pool from the wait-to-compute ratio, then cap it by the narrowest resource downstream, usually the connection pool."
- "With `submit`, an exception sits inside the Future until somebody calls `get`, so fire-and-forget tasks use `execute` or log inside the task."
- "On shutdown we call `shutdown`, wait with a timeout, and only then fall back to `shutdownNow`."
- "On Java 21 to 23, blocking inside `synchronized` pins a virtual thread to its carrier; Java 24 fixed that."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
