---
title: "CompletableFuture and asynchronous programming in Java"
description: "Future vs CompletableFuture, choosing the executor (the common ForkJoinPool trap), thenApply/thenCompose/thenCombine/allOf/anyOf, exception handling and CompletionException, timeouts, the limits of cancel, fanning out to several services measured on JDK 21, carrying MDC/SecurityContext, Spring @Async proxy traps, when virtual threads are simpler, and structured concurrency."
date: 2026-11-18
area: concurrency
level: senior
kind: concept
series: backend-fundamentals
tags: [completablefuture, async, forkjoinpool, spring-async, structured-concurrency]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · [2. Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock) · [3. ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread) · **4. CompletableFuture**

A dashboard API calls three services: call them one after another and the user waits for the sum, call them in parallel and the user waits only for the slowest. This post shows how to do that correctly with `CompletableFuture` (executor, errors, timeouts, trace id), and when to write blocking code on virtual threads instead of a callback chain. Read [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread) first; every number here comes from JDK 21 on my 10-core machine.

:::summary
- `Future` only has a blocking `get()`; `CompletableFuture` (CF) lets you chain the next step, combine results, and handle errors and timeouts without blocking.
- Trap #1: `supplyAsync(...)` without an executor runs on the common `ForkJoinPool` (cores − 1 threads, shared by the whole JVM). Blocking I/O there chokes it: 50 calls of 100 ms took 620 ms instead of ~100 ms.
- `thenApply` = transform the value, `thenCompose` = chain another CF (flatMap), `thenCombine`/`allOf` = wait for several branches, `anyOf` = take the first branch to finish.
- An error flowing through the chain is wrapped in `CompletionException`; `join()` throws it, `get()` throws `ExecutionException`. Always unwrap before checking the type.
- `orTimeout`/`completeOnTimeout` only complete the CF; `cancel(true)` does not interrupt the running task. The work underneath keeps going, so the real timeout belongs on the HTTP/JDBC client.
- ThreadLocals (MDC, `SecurityContext`) don't move to other threads by themselves: wrap the executor with a `TaskDecorator`/wrapper. `@Async` works only through the proxy: calling it from the same class runs synchronously.
- Trade-off: on Java 21, virtual threads + blocking code are often easier to read than a CF chain and just as fast (508 ms vs 506 ms in the fan-out test).

**Picture it:** a CF is a ticket from the laundry counter. You don't stand and wait; you leave instructions up front: "after washing, iron it, then deliver it home", plus "if it takes more than 2 hours, call me".
:::

**At a glance:**

```mermaid
flowchart LR
  R[Request] --> E["Own executor or virtual threads"]
  E --> A[supplyAsync A]
  E --> B[supplyAsync B]
  E --> C[supplyAsync C]
  A --> J["allOf / thenCombine"]
  B --> J
  C --> J
  J --> T["orTimeout + exceptionally"]
  T --> O["Result or fallback"]
  X["Traps: commonPool, lost MDC, cancel doesn't stop work"] -.-> E
```

::::sheet
### Future and CompletableFuture
A `Future` only gives its result through a blocking `get()`. A **`CompletableFuture`** (CF) lets you register the next step, combine results, and handle errors and timeouts **without blocking**.

| | `Future` | `CompletableFuture` |
| --- | --- | --- |
| Chaining | None | `thenApply`, `thenCompose` |
| Errors | `get()` throws | `exceptionally`, `handle` |
| `cancel(true)` | Interrupts the thread | Does not interrupt |

### Always pass an executor
`supplyAsync` without an executor runs on the **common `ForkJoinPool`**: cores − 1 threads, shared by the whole JVM. Blocking I/O there clogs it.

| 50 I/O calls of 100 ms | Time |
| --- | --- |
| common pool (9 threads) | 620 ms |
| `newFixedThreadPool(16)` | 411 ms |
| A virtual thread per task | 103 ms |

### Composing steps
Pick by the shape of the dependency. Calling three services in parallel waits only for **the slowest** (506 ms instead of 1,013 ms).

```java
user.thenApply(User::email);        // map
user.thenCompose(u ->               // flatMap
    supplyAsync(() -> orders.of(u), io));
user.thenCombine(points, View::new); // 2 branches
allOf(a, b, c).thenApply(v ->
    merge(a.join(), b.join(), c.join()));
anyOf(primary, replica);  // first to finish
```

### Errors and timeouts
An error skips the following steps and reaches the first error handler, wrapped in a **`CompletionException`**. `orTimeout` only changes the CF's state; **the task underneath keeps running**.

```mermaid
flowchart TD
  A["Step fails"] --> B["thenX steps skipped"]
  B --> C["exceptionally / handle"]
  C --> D["Unwrap getCause, then check type"]
  T["orTimeout, cancel"] -.->|thread still busy| E["Real timeout in HTTP, JDBC client"]
```

### Context and virtual threads
MDC and `SecurityContext` live in a `ThreadLocal` and don't follow to other threads: **wrap the executor** with a `TaskDecorator`. On Java 21, virtual threads with blocking code are often easier to read and just as fast.

- `@Async` called within the same class runs synchronously
- `@Async` returning `CompletableFuture<T>` lets callers handle errors
- Virtual threads + blocking: 508 ms, CF: 506 ms
- Structured concurrency: one failure really cancels the rest

### Remember
- `thenApply` with a CF-returning function gives `CF<CF<T>>`.
- `allOf` is not fail-fast: it waits for every branch.
- `whenComplete` only observes; the error still propagates.
- Fan-out needs bulkheads and per-branch timeouts.
### Interview points
- `thenApply` vs `thenCompose`? → thenApply maps a value, thenCompose chains another CF.
- Does `cancel(true)` stop the task? → No, the CF is only marked cancelled.
- CF or virtual threads? → Java 21: virtual threads + blocking; CF at library edges.
### Common mistakes
- `supplyAsync` doing I/O on the common pool clogs the whole JVM.
- `exceptionally(ex -> null)` at the end swallows even `NullPointerException` bugs.
- One `...Async` step without an executor loses the MDC trace id.
::::

## 1. Future and CompletableFuture

**Key idea:** a `Future` is "a result that will exist", but you can only get it by blocking in `get()`. `CompletableFuture` adds two things: it can be completed by anyone (`complete`), and you can register what to do next once the result arrives (`thenApply`, `exceptionally`…).

| | `Future` (Java 5) | `CompletableFuture` (Java 8+) |
| --- | --- | --- |
| Getting the result | blocking `get()`, with a timeout variant | blocking `join()`/`get()`, or non-blocking callbacks |
| Chaining | none | `thenApply`, `thenCompose`, `thenAccept`… |
| Combining | loop over `get()` yourself | `thenCombine`, `allOf`, `anyOf` |
| Errors | `ExecutionException` on `get()` | `exceptionally`, `handle`, `whenComplete` |
| Timeouts | only `get(timeout)` | `orTimeout`, `completeOnTimeout` (Java 9) |
| `cancel(true)` | interrupts the running thread | does **not** interrupt, only marks it cancelled |

CF implements both `Future` and `CompletionStage` ("one step in a chain"). The JDK's `HttpClient.sendAsync`, Spring's `@Async` and `KafkaTemplate.send` (Spring Kafka 3) all return a CF. Plain `Future` and `Callable` are in [part 1 of the thread series](/en/posts/thread-va-concurrency-co-ban).

::::deep[The methods you'll use, grouped by job]
- **Start:** `supplyAsync(supplier, executor)` (with a result), `runAsync(runnable, executor)` (no result), `completedFuture(v)`, `failedFuture(ex)` (Java 9).
- **Transform/consume:** `thenApply(fn)`, `thenAccept(consumer)`, `thenRun(runnable)`.
- **Chain another CF:** `thenCompose(fn -> CF)`.
- **Combine:** `thenCombine(other, bifn)`, `allOf(cfs...)` (returns `CF<Void>`), `anyOf(cfs...)` (returns `CF<Object>`).
- **Errors:** `exceptionally(fn)`, `handle(bifn)`, `whenComplete(biconsumer)`, `exceptionallyCompose` (Java 12).
- **Time:** `orTimeout`, `completeOnTimeout`, `CompletableFuture.delayedExecutor(...)` (Java 9).
- **Inspect:** `isDone`, `isCompletedExceptionally`, `resultNow()`/`state()` (Java 19).

Every `thenX` comes in three forms: `thenX(fn)`, `thenXAsync(fn)`, `thenXAsync(fn, executor)` (section 2).
::::

## 2. Which executor it runs on

**Key idea:** always pass an executor to `supplyAsync`/`runAsync` and to the `...Async` variants. Without one, the work runs on the common `ForkJoinPool`, a pool shared by the whole JVM with only cores − 1 threads, designed for computation, not for waiting on I/O.

Parallel streams and many libraries also run on that pool, so one blocking call there makes everything else queue up.

Measured on a 10-core machine (`commonPool parallelism = 9`), 50 "I/O calls", each `sleep(100)`:

| Executor | Time (2 runs) | Why |
| --- | --- | --- |
| common `ForkJoinPool` (9 threads) | 620 ms, 622 ms | 50 / 9 ≈ 6 rounds × 100 ms |
| `newFixedThreadPool(16)` | 411 ms, 409 ms | 50 / 16 ≈ 4 rounds |
| one virtual thread per task | 103 ms, 105 ms | all 50 wait at once |

:::pitfall[`supplyAsync` without an executor runs blocking I/O on the common pool]{level=mid}
`CompletableFuture.supplyAsync(() -> restClient.get()...)` looks harmless, but it holds one of the common pool's few threads for the whole network wait. Under load, every other CF and parallel stream in the JVM stalls with it. Fix: pass a dedicated, bounded executor (or a virtual-thread executor on Java 21), name its threads so thread dumps are readable, and put a metric on its queue.
:::

::::deep[Which thread a callback runs on, and why it matters]
- `thenApply(fn)` (no `Async`) runs on the thread that completed the previous step, or right on the calling thread if the CF is already done. `thenApplyAsync(fn)` without an executor goes back to the common pool: in my test that step ran on `ForkJoinPool.commonPool-worker-1` even though the previous step ran on a dedicated executor.
- With async HTTP clients (the JDK `HttpClient`, Netty), the completing thread is the client's I/O thread. Heavy work in `thenApply` there blocks the client's event loop.
- A non-`Async` callback can run on the **calling request's** thread if the CF is already complete, so timing and ThreadLocals depend on a race and are hard to reproduce.
- Rule of thumb: light steps (mapping a DTO) use `thenApply`; heavy or blocking steps use `thenApplyAsync(fn, executor)` with an explicit executor.
- The common pool has `parallelism = cores − 1`. If that's < 2 (a 1-CPU container), CF uses **a new thread per task** instead of a pool: no more choking, but no limit either. Setting `-Djava.util.concurrent.ForkJoinPool.common.parallelism=N` is a band-aid, not a replacement for your own executor.
::::

## 3. Composing steps: thenApply, thenCompose, thenCombine, allOf, anyOf

**Key idea:** pick by the shape of the dependency. One step transforms a value: `thenApply`. The next step makes an async call based on the previous result: `thenCompose`. Several independent branches: `thenCombine` (two) or `allOf` (many). The fastest branch wins: `anyOf`.

```java
CompletableFuture<User> user = supplyAsync(() -> userClient.get(id), io);

user.thenApply(User::email);                                  // map
user.thenCompose(u -> supplyAsync(() -> orderClient.of(u), io)); // flatMap, avoids CF<CF<...>>
user.thenCombine(pointsCf, (u, p) -> new View(u, p));          // two independent branches
CompletableFuture.allOf(a, b, c).thenApply(v -> merge(a.join(), b.join(), c.join()));
CompletableFuture.anyOf(primary, replica);                     // CF<Object>, needs a cast
```

Using `thenApply` with a function that returns a CF gives you `CompletableFuture<CompletableFuture<T>>`, like `map` instead of `flatMap` on a Stream. `allOf` returns `CF<Void>`, so you read results by calling `join()` on each CF inside the callback: they are done by then, so `join()` doesn't block.

:::til[`allOf` does not fail fast]{level=mid}
`allOf` completes only when **every** branch is done, even if one branch failed right away. Measured: one branch throws immediately, the other runs for 400 ms; `allOf(...).join()` throws after **400 ms**, not 0 ms. To stop early you write it yourself (Exercise 2) or use structured concurrency (section 8). `anyOf` is the opposite: the first branch to finish, success or failure, decides the result.
:::

## 4. Handling exceptions

**Key idea:** an error in one step skips the `thenX` steps after it and goes straight to the first error handler. On the way it gets wrapped in `CompletionException`, so error-handling code must unwrap `getCause()` before checking the type.

| Method | Receives | Returns | Use it for |
| --- | --- | --- | --- |
| `exceptionally(ex -> v)` | only on error | a replacement value | fallback |
| `handle((v, ex) -> r)` | both cases | a new value | turning result and error into one type |
| `whenComplete((v, ex) -> {})` | both | the **same** result/error | logging, metrics, cleanup |

Measured on JDK 21:

```text
A1 join  -> CompletionException / cause IllegalStateException
A2 get   -> ExecutionException / cause IllegalStateException
B1 supplyAsync throws, exceptionally sees          : CompletionException
B2 completeExceptionally(X), exceptionally sees    : IllegalStateException
B3 completeExceptionally(X) then thenApply, sees   : CompletionException
C1 handle -> fallback
C2 whenComplete still rethrows: orders down
```

The lesson from B1–B3 (basics in [exceptions in Java](/en/posts/exception-trong-java)): whether it's wrapped depends on where the error came from. Don't write `if (ex instanceof TimeoutException)`; write an `unwrap` helper that peels off every `CompletionException`/`ExecutionException` first.

```java
static Throwable unwrap(Throwable t) {
    while ((t instanceof CompletionException || t instanceof ExecutionException) && t.getCause() != null)
        t = t.getCause();
    return t;
}
```

:::pitfall[`whenComplete` doesn't swallow errors, a misplaced `exceptionally` swallows too much]{level=mid}
`whenComplete` only looks: the error still reaches the caller (C2). On the other hand, one `exceptionally(ex -> null)` at the end of the chain turns every error, including a `NullPointerException` bug, into a silent `null`. Put the fallback right after the call that can fail, only for the errors you expect, and always log or count a metric when the fallback is used.
:::

## 5. Timeouts and the limits of cancel

**Key idea:** `orTimeout(d)` completes the CF with a `TimeoutException` after `d`; `completeOnTimeout(v, d)` completes it with a default value. Both, and `cancel(true)` as well, **only change the CF's state**. The task underneath keeps running and keeps its thread.

```text
D1 orTimeout -> TimeoutException after 306 ms
D2 completeOnTimeout -> cached after 305 ms
E1 cancel(true) = true, isCancelled = true
E2 task still finished? finished=true, interrupted=false
E3 Future from executor.submit(): interrupted=true
```

The Javadoc of `CompletableFuture.cancel` says the `mayInterruptIfRunning` parameter "has no effect", because CF doesn't use interrupts to control processing. A `Future` from `executor.submit()` (a `FutureTask`) does interrupt (E3).

- A timeout on a CF is a **timeout for the waiter**, not for the resource: 16 hung calls on a 16-thread pool means the CFs timed out but the threads are still busy.
- The timeout that protects resources goes on the client: the HTTP client's read timeout, the JDBC query timeout ([timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)).
- To really stop work: a cancellation flag in the task, a `Future` from `submit()`, or structured concurrency.

:::pitfall[`cancel(true)` on a CompletableFuture doesn't stop running work]{level=senior}
Code like "time out, then `cancel(true)` to be safe" gives a false sense of safety. The CF is marked cancelled and later steps get a `CancellationException`, but the thread is still waiting on the socket. When a downstream hangs, the thread pool drains while the logs say "timeout, cancelled". Always have a timeout at the I/O layer, and measure the executor's busy threads.
:::

## 6. Fanning out to several services and merging

**Key idea:** run independent calls in parallel and the time is ≈ the slowest call instead of the sum. A real design needs three more things: a bounded executor, a timeout per branch, and a decision about which branches are required and which may be missing (degraded).

Measured with three fake "services" of 300 ms, 500 ms and 200 ms:

| Approach | Time |
| --- | --- |
| Sequential calls | 1013 ms, 1014 ms |
| CF `supplyAsync` + `allOf` on a 16-thread pool | 506 ms, 506 ms |
| Virtual threads + `Future.get()` (blocking code) | 512 ms, 508 ms |

```java
var pf  = CompletableFuture.supplyAsync(FanOut::profile, io);
var of  = CompletableFuture.supplyAsync(FanOut::orders, io);
var ptf = CompletableFuture.supplyAsync(FanOut::points, io);
Dashboard d = CompletableFuture.allOf(pf, of, ptf)
    .thenApply(v -> new Dashboard(pf.join(), of.join(), ptf.join()))
    .join();
```

```mermaid
sequenceDiagram
  participant API as Dashboard API
  participant P as profile (300 ms)
  participant O as orders (500 ms)
  participant S as points (200 ms)
  API->>P: supplyAsync
  API->>O: supplyAsync
  API->>S: supplyAsync
  S-->>API: 200 ms
  P-->>API: 300 ms
  O-->>API: 500 ms
  Note over API: allOf done at ~506 ms, merge results
```

Three design decisions:

- **Required vs optional branches.** No profile means an error; no reward points means 0 plus a `degraded` flag.
- **Time budget.** The API's overall timeout is larger than each branch timeout and smaller than the caller's timeout.
- **Downstream capacity.** 200 req/s × 3 branches = 600 calls/s. You need a bulkhead (a separate limit per downstream) so one slow service can't eat the threads of the other branches, and an HTTP client connection pool big enough for it ([HTTP client pools](/en/posts/connection-pool-hikaricp)).

:::tradeoff[Parallel fan-out: faster, but it multiplies load and failure modes]{level=senior}
Going parallel cuts latency from the sum to the max, but: load on downstreams spikes at the same moment, the API's p99 follows its slowest branch, and there are more ways to partially fail. Fan out only when the branches are truly independent and latency is a measured problem; if one API calls 10 services, revisit the service boundaries or use pre-aggregated data ([microservice boundaries](/en/posts/microservices-ranh-gioi-service)).
:::

## 7. Context propagation and Spring `@Async`

**Key idea:** MDC (the trace id in logs), `SecurityContext` (the current user) and the transaction all live in the request thread's `ThreadLocal`s. Executor threads don't have them, so async code must carry them by wrapping the executor. `@Async` adds its own trap: it's a proxy and only works when called from outside the bean.

Measured: set `MDC = "trace-abc"` on the calling thread, then `runAsync`:

```text
F1 not wrapped : traceId=null
F2 wrapped     : traceId=trace-abc
F3 thenApplyAsync without executor -> ForkJoinPool.commonPool-worker-1 traceId=null
```

F3: a single `...Async` step that forgets the executor is enough to drop the context. The wrapper:

```java
Executor ctxExec = task -> {
    Map<String, String> mdc = MDC.getCopyOfContextMap();     // capture on the calling thread
    io.execute(() -> {
        Map<String, String> old = MDC.getCopyOfContextMap();
        if (mdc != null) MDC.setContextMap(mdc); else MDC.clear();
        try { task.run(); } finally {                         // always restore
            if (old != null) MDC.setContextMap(old); else MDC.clear();
        }
    });
};
```

In Spring this logic is a `TaskDecorator` attached to a `ThreadPoolTaskExecutor`. `SecurityContext` has a ready-made `DelegatingSecurityContextAsyncTaskExecutor`; OpenTelemetry tracing has `Context.taskWrapping(executor)` (section "Where context gets lost" in [distributed tracing](/en/posts/distributed-tracing-opentelemetry)); Micrometer Context Propagation bundles several kinds into one `ContextSnapshot`.

**`@Async` traps** (needs `@EnableAsync`):

- **Calling it from the same class** (`this.sendMail()`) goes straight to the object, not through the proxy, so it runs **synchronously** without any warning; same trap as `@Transactional` ([proxies in Spring](/en/posts/ioc-va-dependency-injection)).
- The method must be interceptable by the proxy: not `private`, not `final`, called on a Spring-managed bean (not an object you `new`ed).
- Returning `void` means errors only reach the `AsyncUncaughtExceptionHandler` (logs by default); return `CompletableFuture<T>` so the caller can handle them.
- The caller's transaction does **not** follow; `@Transactional` on the async method is a new transaction that can't see the caller's uncommitted data.

::::deep[The default executor behind `@Async`]
- Spring Boot creates `applicationTaskExecutor` (a `ThreadPoolTaskExecutor`, 8 core threads and an unbounded queue by default, tuned via `spring.task.execution.*`). Set `queue-capacity` so overload shows up as rejections instead of growing memory.
- With `spring.threads.virtual.enabled=true` (Boot 3.2+) it uses virtual threads.
- Without Spring Boot and without a declared executor, Spring uses `SimpleAsyncTaskExecutor`: a new thread per call, no limit.
::::

:::pitfall[`@Async` called from its own class runs synchronously]{level=mid}
`OrderService.place()` calls `this.notifyAsync()`, which has `@Async`: the log still prints, but the API is slower by exactly the mail-sending time, and the thread name in the log is a Tomcat thread. The reason: an internal call doesn't go through the proxy. Fix: move the method to another bean and inject it, or use an executor directly. Quick check: log `Thread.currentThread().getName()` inside the async method.
:::

## 8. Virtual threads, blocking code and structured concurrency

**Key idea:** CF was born when threads were expensive, so it had to be "non-blocking". On Java 21 virtual threads are cheap, so for business code that does I/O the simple way is often one virtual thread per branch with plain blocking code and plain `try/catch`: as fast as CF (508 vs 506 ms) and it reads like sequential code.

```java
try (var vt = Executors.newVirtualThreadPerTaskExecutor()) {
    Future<Profile> p = vt.submit(() -> profileClient.get(id));   // blocking, with a read timeout
    Future<Orders>  o = vt.submit(() -> orderClient.of(id));
    return new Dashboard(p.get(), o.get());                        // readable stack traces
}
```

Configuring virtual threads, pinning and limiting with a semaphore are covered in [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread); I won't repeat them here.

:::tradeoff[A CompletableFuture chain or virtual threads + blocking code]{level=senior}
- **Virtual threads + blocking:** easy to read, normal debugging and stack traces, exceptions are plain exceptions, ThreadLocals within the same thread just work. Needs Java 21, and you still limit concurrency per downstream.
- **CF:** fits when the underlying API is already async (`HttpClient.sendAsync`, `KafkaTemplate.send`), when you need per-step composition or timeouts, or when you're still on Java 17. The cost: nested callbacks, broken stack traces, wrapped errors, context you carry by hand.
- **Reactive (WebFlux/Reactor):** when the whole stack is already reactive and you need back-pressure along the data flow; don't mix it with blocking code.

My default for new business code on Java 21: virtual threads + blocking; CF at the edges, where a library hands you a CF.
:::

**Structured concurrency** (preview, JEP 453 in JDK 21) groups subtasks into a scope: the scope closes only when every subtask is done, and if one fails the others are **really cancelled** (interrupted). Measured with `ShutdownOnFailure`, with the `points` branch failing at 100 ms:

```text
ok profile,orders,points after 504 ms
  profile cancelled (interrupted)
  orders cancelled (interrupted)
error: points down after 102 ms
```

That's the fail-fast and real cancellation that `allOf` lacks.

::::deep[StructuredTaskScope code on JDK 21 and the state of the API]
```java
// java --enable-preview --source 21 Scope.java
try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
    var p  = scope.fork(() -> call("profile", 300, false));
    var o  = scope.fork(() -> call("orders", 500, false));
    var pt = scope.fork(() -> call("points", 100, true));   // throws
    scope.join().throwIfFailed();                            // ExecutionException, the other branches get interrupted
    return new Dashboard(p.get(), o.get(), pt.get());
}
```
- The API is still a preview and changed shape in JDK 25 (JEP 505: `StructuredTaskScope.open()` with a `Joiner`, dropping the `ShutdownOnFailure`/`ShutdownOnSuccess` subclasses). Don't use it in production code that has to stay stable across JDK releases.
- Its companion is `ScopedValue` (preview in JDK 21, final in JDK 25, JEP 506): an immutable value bound to a scope and inherited by subtasks; it's the intended replacement for ThreadLocal for context like the user or trace id.
::::

## Exercises

### Exercise 1: A dashboard with timeouts and degradation

**Task:** the dashboard API calls `profile` (required), `orders` and `points` (optional). Each branch gets at most 800 ms. If an optional branch fails or times out, return an empty value and add the branch name to a `degraded` list. Simulate: `profile` takes 300 ms, `orders` hangs for 2 s, `points` throws a 503.

### Exercise 2: An `allOf` that stops early

**Task:** write `allOrFail(List<CF<T>>)`: on success it returns a `List<T>`; if any branch fails it reports the error **immediately** and cancels the rest.

::::deep[Solutions to Exercises 1 and 2 (run on JDK 21)]
```java
static Dashboard load(Executor io) {
    List<String> degraded = Collections.synchronizedList(new ArrayList<>());
    var p = CompletableFuture.supplyAsync(Exercise::profile, io)
            .orTimeout(800, TimeUnit.MILLISECONDS);                  // required: an error fails the request
    var o = CompletableFuture.supplyAsync(Exercise::orders, io)
            .orTimeout(800, TimeUnit.MILLISECONDS)
            .exceptionally(ex -> { degraded.add("orders:" + unwrap(ex).getClass().getSimpleName()); return List.of(); });
    var pt = CompletableFuture.supplyAsync(Exercise::points, io)
            .exceptionally(ex -> { degraded.add("points:" + unwrap(ex).getMessage()); return 0; });
    return CompletableFuture.allOf(p, o, pt)
            .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.copyOf(degraded)))
            .join();
}

static <T> CompletableFuture<List<T>> allOrFail(List<CompletableFuture<T>> cfs) {
    var result = new CompletableFuture<List<T>>();
    var failed = new AtomicBoolean();
    for (var cf : cfs) cf.whenComplete((v, ex) -> {
        if (ex == null || !failed.compareAndSet(false, true)) return;  // first error only
        Throwable cause = unwrap(ex);
        cfs.forEach(c -> c.cancel(true));        // cancel the rest first
        result.completeExceptionally(cause);     // then tell the caller
    });
    CompletableFuture.allOf(cfs.toArray(CompletableFuture[]::new))
            .thenRun(() -> result.complete(cfs.stream().map(CompletableFuture::join).toList()));
    return result;
}
```

Output (on a virtual-thread executor):

```text
Exercise 1: Dashboard[profile=vinh, orders=[], points=0, degraded=[points:points 503, orders:TimeoutException]] after 817 ms
Exercise 2: failed after 106 ms: boom, slow.isCancelled=true
```

Notes:

- Exercise 1 takes ~810 ms because it waits for the `orders` timeout. The `orders` thread keeps hanging until the 2 s are up (section 5), so in real code the 800 ms belongs in the HTTP client's read timeout.
- In Exercise 2, my first version cancelled inside the callback without the `failed` flag: `cancel` re-triggered that same callback with a `CancellationException`, and the caller got a `CancellationException` instead of the original error. The `compareAndSet` flag fixes both: only the first error is handled, and cancellation happens before the caller wakes up.
- `slow.isCancelled=true`, yet the `slow` task still sleeps the full 1 s: again the limit of `cancel` on CF. For a real interrupt, use structured concurrency.
::::

## Remember

- Can you explain why `supplyAsync` without an executor is dangerous for I/O, and where 620 ms vs 103 ms comes from?
- Pick the right one of `thenApply`/`thenCompose`/`thenCombine`/`allOf`/`anyOf` from the shape of the dependency.
- Know when an error is wrapped in `CompletionException` and why you unwrap it.
- Explain why `orTimeout` and `cancel(true)` don't free a thread, and where the real timeout belongs.
- Carry MDC/`SecurityContext` onto an executor, and spot an `@Async` method called internally.

## Interview questions

### Junior

:::interview[How do `Future` and `CompletableFuture` differ?]{level=junior}
**A `Future` only gives you the result by blocking in `get()`; a `CompletableFuture` lets you chain the next step, combine results, and handle errors and timeouts without blocking a thread.**
A CF can also be completed by hand (`complete`, `completeExceptionally`) and implements `CompletionStage`. An often-missed difference: `cancel(true)` on a `Future` from an executor interrupts the thread; on a CF it doesn't.
:::

### Mid

:::interview[How do `thenApply` and `thenCompose` differ?]{level=mid}
**`thenApply` transforms the value (map); `thenCompose` is for when your function returns another CF, and it flattens it into `CF<T>` instead of `CF<CF<T>>` (flatMap).**
Example: fetch the user, then asynchronously fetch that user's orders, is `thenCompose`. Two independent calls in parallel, then merged, is `thenCombine`.
:::

:::interview[Where does `supplyAsync` run without an executor, and why is that a problem?]{level=mid}
**On the common `ForkJoinPool`, a JVM-wide pool with cores − 1 threads meant for computation. Blocking I/O there chokes every other CF and parallel stream.**
I measured 50 calls that wait 100 ms each: common pool 620 ms, a 16-thread pool 410 ms, virtual threads 103 ms. Always pass a bounded executor with clear thread names, including for the `...Async` variants.
:::

:::interview[How do `join()` and `get()` differ when the task fails? Which exception does `exceptionally` receive?]{level=mid}
**`join()` throws `CompletionException` (unchecked), `get()` throws `ExecutionException` (checked); both wrap the original error in `getCause()`. `exceptionally` usually receives a `CompletionException`, unless that CF was completed with `completeExceptionally` directly.**
So code that checks the error type must unwrap first. `handle` receives both the result and the error; `whenComplete` only observes, and the error keeps propagating.
:::

:::interview[Which thread runs a `thenApply` callback, and which runs a `thenApplyAsync` one?]{level=mid}
**`thenApply` runs on the thread that completes the previous stage; if that stage is already done when you attach the callback, it runs right away on the thread calling `thenApply`. `thenApplyAsync` always hands the callback to an executor (the one you pass, or the common pool).**

- So a `thenApply` callback may run on the HTTP client's I/O thread, on the `supplyAsync` pool thread, or on the request thread: you can't predict it.
- A heavy or blocking callback (a DB call, an API call) after `thenApply` occupies someone else's thread, for example a non-blocking client's event loop. Use `thenApplyAsync(fn, executor)` for heavy steps.
- `thenApplyAsync(fn)` without an executor runs on `ForkJoinPool.commonPool()`, with the trap from section 2 and the lost context from section 7.
- A light callback (mapping to a DTO) is fine with `thenApply` and saves a thread hop.
:::

:::interview[Where does an exception from a `void` `@Async` method go? Does the caller's transaction follow?]{level=mid}
**The exception never reaches the caller: Spring passes it to the `AsyncUncaughtExceptionHandler` (by default `SimpleAsyncUncaughtExceptionHandler`, which just logs at ERROR). The caller's transaction does not follow, because a transaction is bound to the calling thread's `ThreadLocal`.**

- For the caller to see the failure: return `CompletableFuture<T>`; the exception lives in the future (`join()` throws `CompletionException`).
- To handle `void` failures on purpose (metric, alert, retry table): implement `AsyncConfigurer.getAsyncUncaughtExceptionHandler()`.
- `@Async` + `@Transactional` on one method: a new transaction opens **inside** the async thread. It can't see the caller's uncommitted data; if it needs that data, trigger the async work **after** commit (`@TransactionalEventListener(phase = AFTER_COMMIT)`).
- Don't use `@Async` to "dodge" a long transaction; work that must happen (the order email) belongs in an outbox or a queue, because tasks in the pool are lost when the app dies.
:::

### Senior

:::interview[Your API calls three services in parallel, and one of them sometimes hangs. How do you design it?]{level=senior}
**A bounded executor (or virtual threads + a semaphore per downstream), a timeout at the HTTP client for each branch, a split between required and degradable branches, and an overall time budget below the caller's timeout.**
- `orTimeout` only releases the waiter; the thread still hangs if the client has no read timeout.
- Optional branches: `exceptionally` returns a default, marks the response `degraded`, and counts a metric.
- A bulkhead so the hanging service can't eat the other branches' threads; a circuit breaker if it hangs for long.
- Watch the p99 of each branch, because the API's p99 equals its worst branch.
:::

:::interview[Logs from async code lose the trace id and the user. Why, and how do you fix it?]{level=senior}
**MDC and `SecurityContext` live in the request thread's ThreadLocals; executor threads don't have them. Fix it by capturing the context on the calling thread and setting (then cleaning) it inside the task, usually via a `TaskDecorator` or a pre-wrapped executor.**
- Spring Security: `DelegatingSecurityContextAsyncTaskExecutor`. OpenTelemetry: `Context.taskWrapping(executor)`. Micrometer Context Propagation for several kinds at once.
- The remaining trap: one `...Async` step without an executor falls back to the common pool and loses the context. Clean up in `finally` so it doesn't leak into the next task.
:::

:::interview[A method has `@Async` but still runs synchronously. What are the causes?]{level=senior}
**Most often it's called from the same class (`this.method()`), so it bypasses the proxy; other causes are a missing `@EnableAsync`, a `private`/`final` method, or calling it on an object you created with `new` instead of a bean.**
Check the thread name in the logs. Other traps: `void` means errors are only logged, the caller's transaction doesn't follow, and Boot's default executor has an unbounded queue, so set `queue-capacity`.
:::

:::interview[With virtual threads in Java 21, do we still need `CompletableFuture`?]{level=senior}
**For business code doing I/O, usually not: virtual threads + blocking code are just as fast (I measured 508 ms vs 506 ms) and easier to read and debug. CF still fits when a library already returns a CF, when you need per-step composition or timeouts, or when you're on Java 17.**
Both approaches need per-downstream concurrency limits and client-side timeouts. Fail-fast and real cancellation are where structured concurrency beats both, but in JDK 21–25 it is still a preview.
:::

:::interview[What do structured concurrency and `ScopedValue` solve that `CompletableFuture` and `ThreadLocal` don't?]{level=senior}
**Structured concurrency ties subtasks' lifetimes to the block that created them: the block only exits once every subtask is done, and if one fails the others are really cancelled. `ScopedValue` is immutable context bound to a block of code, visible to subtasks inside the scope.**

- With `CompletableFuture`, subtasks live apart from the caller: `allOf` still waits for the slow branch after another branch failed, `cancel` doesn't interrupt a running task, and a caller that times out walks away while the task keeps running. Thread dumps don't show the parent-child relationship either.
- With `ThreadLocal`, values are mutable, need a manual `remove()` (leaks in pools), and don't flow to executor threads by themselves. `ScopedValue.where(USER, u).run(...)` binds once, ends when the block exits, is cheap to read, and is inherited by tasks `fork`ed in a `StructuredTaskScope`.
- Status: `ScopedValue` is final as of JDK 25; `StructuredTaskScope` is still a preview and its API changed in JDK 25, so production code today still uses virtual threads + an executor (or CF) and carries context by hand.
:::

## Useful phrases for interviews

- "The dashboard fans out to three services and merges the results, so latency is the slowest call, not the sum."
- "I never call supplyAsync without an executor, because blocking I/O on the common pool starves the whole JVM."
- "I use thenCompose when the next step is itself asynchronous, so I don't end up with nested futures."
- "We unwrap the CompletionException before checking the cause."
- "orTimeout releases the caller, not the thread; the real timeout lives in the HTTP client."
- "The points service is optional, so it has a fallback of zero and the response degrades gracefully."
- "Context propagation is why our async logs still carry the trace id."
- "Self-invocation bypasses the proxy, so @Async silently does nothing."
- "On Java 21 I'd rather write blocking code on virtual threads than a long CompletableFuture chain."
- "Structured concurrency cancels sibling tasks when one fails, which allOf doesn't do."

---

Self-compiled notes from official documentation and hands-on practice.
