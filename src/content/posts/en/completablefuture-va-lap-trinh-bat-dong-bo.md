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

A dashboard API calls three services: call them one after another and the user waits for the sum, call them in parallel and the user waits only for the slowest. This post does that correctly with `CompletableFuture` (executor, errors, timeouts, trace id), and shows when blocking code on virtual threads is simpler. Read [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread) first; every number here comes from JDK 21 on my 10-core machine.

:::summary
- `CompletableFuture` (CF) chains steps, combines branches, handles errors and timeouts without blocking like `Future`.
- Trap #1: `supplyAsync(...)` without an executor runs I/O on the common `ForkJoinPool`: 620 ms instead of 103 ms.
- `thenApply` maps a value, `thenCompose` chains another CF, `allOf` waits for every branch (not fail-fast).
- Errors arrive wrapped in `CompletionException` (`join()`) or `ExecutionException` (`get()`): unwrap first.
- `orTimeout` and `cancel(true)` don't stop the work underneath: real timeouts belong on the HTTP/JDBC client.
- MDC and `SecurityContext` don't move to executors by themselves: wrap with a `TaskDecorator`; self-invoked `@Async` runs synchronously.
- Java 21: virtual threads + blocking code read easier than CF and are as fast (508 ms vs 506 ms).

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

**Key idea:** a `Future` only gives its result through a blocking `get()`; a CF can be completed by anyone (`complete`) and lets you register the next step (`thenApply`, `exceptionally`…).

| | `Future` (Java 5) | `CompletableFuture` (Java 8+) |
| --- | --- | --- |
| Getting the result | blocking `get()`, with a timeout variant | blocking `join()`/`get()`, or non-blocking callbacks |
| Chaining | none | `thenApply`, `thenCompose`, `thenAccept`… |
| Errors | `ExecutionException` on `get()` | `exceptionally`, `handle`, `whenComplete` |
| Timeouts | only `get(timeout)` | `orTimeout`, `completeOnTimeout` (Java 9) |
| `cancel(true)` | interrupts the running thread | does **not** interrupt, only marks it cancelled |

::::deep[The methods you'll use, grouped by job]
The JDK's `HttpClient.sendAsync`, Spring's `@Async` and `KafkaTemplate.send` (Spring Kafka 3) all return a CF. CF implements both `Future` and `CompletionStage` ("one step in a chain"). With a `Future`, combining several results means looping over `get()` yourself. Plain `Future` and `Callable` are in [part 1 of the thread series](/en/posts/thread-va-concurrency-co-ban).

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

**Key idea:** always pass an executor to `supplyAsync`/`runAsync` and the `...Async` variants; the default is the common `ForkJoinPool`: JVM-wide, cores − 1 threads, built for computation, not for waiting on I/O.

Measured on a 10-core machine (`commonPool parallelism = 9`), 50 "I/O calls", each `sleep(100)`:

| Executor | Time (2 runs) | Why |
| --- | --- | --- |
| common `ForkJoinPool` (9 threads) | 620 ms, 622 ms | 50 / 9 ≈ 6 rounds × 100 ms |
| `newFixedThreadPool(16)` | 411 ms, 409 ms | 50 / 16 ≈ 4 rounds |
| one virtual thread per task | 103 ms, 105 ms | all 50 wait at once |

:::pitfall[`supplyAsync` without an executor runs blocking I/O on the common pool]{level=mid}
`CompletableFuture.supplyAsync(() -> restClient.get()...)` holds a common-pool thread for the whole network wait; under load every other CF and parallel stream in the JVM stalls with it. Fix: a dedicated, bounded executor (or a virtual-thread executor on Java 21) with a metric on its queue.
:::

::::deep[Which thread a callback runs on, and why it matters]
- Parallel streams and many libraries also run on the common pool, so one blocking call there makes everything else queue up. Name your executor's threads so thread dumps are readable.
- `thenApply(fn)` (no `Async`) runs on the thread that completed the previous step, or right on the calling thread if the CF is already done. `thenApplyAsync(fn)` without an executor goes back to the common pool: in my test that step ran on `ForkJoinPool.commonPool-worker-1` even though the previous step ran on a dedicated executor.
- With async HTTP clients (the JDK `HttpClient`, Netty), the completing thread is the client's I/O thread. Heavy work in `thenApply` there blocks the client's event loop.
- A non-`Async` callback can run on the **calling request's** thread if the CF is already complete, so timing and ThreadLocals depend on a race and are hard to reproduce.
- Rule of thumb: light steps (mapping a DTO) use `thenApply`; heavy or blocking steps use `thenApplyAsync(fn, executor)` with an explicit executor.
- The common pool has `parallelism = cores − 1`. If that's < 2 (a 1-CPU container), CF uses **a new thread per task** instead of a pool: no more choking, but no limit either. Setting `-Djava.util.concurrent.ForkJoinPool.common.parallelism=N` is a band-aid, not a replacement for your own executor.
::::

## 3. Composing steps: thenApply, thenCompose, thenCombine, allOf, anyOf

**Key idea:** pick by the shape of the dependency.

| Dependency | Use |
| --- | --- |
| Transform one step's value | `thenApply` |
| Next step makes an async call based on the previous result | `thenCompose` |
| Two independent branches | `thenCombine` |
| Many independent branches | `allOf` |
| First to finish decides (success or failure) | `anyOf` |

```java
CompletableFuture<User> user = supplyAsync(() -> userClient.get(id), io);

user.thenApply(User::email);                                  // map
user.thenCompose(u -> supplyAsync(() -> orderClient.of(u), io)); // flatMap, avoids CF<CF<...>>
user.thenCombine(pointsCf, (u, p) -> new View(u, p));          // two independent branches
CompletableFuture.allOf(a, b, c).thenApply(v -> merge(a.join(), b.join(), c.join()));
CompletableFuture.anyOf(primary, replica);                     // CF<Object>, needs a cast
```

:::til[`allOf` does not fail fast]{level=mid}
One branch throws immediately, the other runs for 400 ms: `allOf(...).join()` throws after **400 ms**, not 0 ms. To stop early: Exercise 2 or structured concurrency (section 8).
:::

::::deep[Return-type traps of thenApply and allOf]
- Using `thenApply` with a function that returns a CF gives you `CompletableFuture<CompletableFuture<T>>`, like `map` instead of `flatMap` on a Stream.
- `allOf` returns `CF<Void>`: read results by calling `join()` on each CF inside the callback; they are done by then, so `join()` doesn't block.
- `allOf` completes only when **every** branch is done, even if one branch failed right away.
::::

## 4. Handling exceptions

**Key idea:** an error skips the `thenX` steps after it and reaches the first error handler, usually wrapped in `CompletionException`: unwrap `getCause()` before checking the type.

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

B1–B3: whether it's wrapped depends on where the error came from ([exceptions in Java](/en/posts/exception-trong-java)), so don't write `if (ex instanceof TimeoutException)`; `unwrap` first:

```java
static Throwable unwrap(Throwable t) {
    while ((t instanceof CompletionException || t instanceof ExecutionException) && t.getCause() != null)
        t = t.getCause();
    return t;
}
```

:::pitfall[`whenComplete` doesn't swallow errors, a misplaced `exceptionally` swallows too much]{level=mid}
`whenComplete` only looks: the error still reaches the caller (C2). But one `exceptionally(ex -> null)` at the end of the chain turns even a `NullPointerException` bug into a silent `null`. Put the fallback right after the call that can fail, only for expected errors, with a log or metric.
:::

## 5. Timeouts and the limits of cancel

**Key idea:** `orTimeout`, `completeOnTimeout` and `cancel(true)` **only change the CF's state**; the task underneath keeps running and keeps its thread.

```text
D1 orTimeout -> TimeoutException after 306 ms
D2 completeOnTimeout -> cached after 305 ms
E1 cancel(true) = true, isCancelled = true
E2 task still finished? finished=true, interrupted=false
E3 Future from executor.submit(): interrupted=true
```

| Mechanism | Really stops the work? |
| --- | --- |
| `orTimeout` / `completeOnTimeout` | No: only releases the waiter |
| `cancel(true)` on a CF | No, only marks it cancelled |
| `Future` from `executor.submit()` (`FutureTask`) | Yes, interrupts (E3) |
| HTTP client read timeout, JDBC query timeout | Yes, protects resources |

:::pitfall[`cancel(true)` on a CompletableFuture doesn't stop running work]{level=senior}
Later steps get a `CancellationException`, but the thread is still waiting on the socket: when a downstream hangs, the pool drains while the logs say "timeout, cancelled". Always have a timeout at the I/O layer, and measure the executor's busy threads.
:::

::::deep[Why cancel doesn't interrupt, and how to really stop work]
- `orTimeout(d)` completes the CF with a `TimeoutException` after `d`; `completeOnTimeout(v, d)` completes it with a default value. It's a **timeout for the waiter**, not for the resource.
- Code like "time out, then `cancel(true)` to be safe" gives a false sense of safety.
- The Javadoc of `CompletableFuture.cancel` says the `mayInterruptIfRunning` parameter "has no effect", because CF doesn't use interrupts to control processing.
- Example: 16 hung calls on a 16-thread pool means the CFs timed out but the threads are still busy.
- Timeouts that protect resources: [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
- To really stop work: a cancellation flag in the task, a `Future` from `submit()`, or structured concurrency.
::::

## 6. Fanning out to several services and merging

**Key idea:** in parallel the time is ≈ the slowest call instead of the sum; a real design also needs a bounded executor, a timeout per branch, and a choice of which branches may be missing (degraded).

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

| Decision | Example |
| --- | --- |
| Required or optional branch | No profile: error; no reward points: 0 plus a `degraded` flag |
| Time budget | Branch timeout < API timeout < caller's timeout |
| Downstream capacity | 200 req/s × 3 branches = 600 calls/s: bulkheads, a big enough [HTTP client pool](/en/posts/connection-pool-hikaricp) |

::::deep[The fan-out trade-off and bulkheads]
:::tradeoff[Parallel fan-out: faster, but it multiplies load and failure modes]{level=senior}
Latency drops from the sum to the max, but load on downstreams spikes at the same moment, the API's p99 follows its slowest branch, and there are more ways to partially fail. Fan out only when the branches are truly independent and latency is a measured problem.
:::

- A bulkhead (a separate limit per downstream) keeps one slow service from eating the threads of the other branches.
- If one API calls 10 services, revisit the service boundaries or use pre-aggregated data ([microservice boundaries](/en/posts/microservices-ranh-gioi-service)).
::::

## 7. Context propagation and Spring `@Async`

**Key idea:** MDC (trace id), `SecurityContext` (user) and the transaction live in the request thread's `ThreadLocal`s; to reach an executor, wrap the executor.

Measured: set `MDC = "trace-abc"` on the calling thread, then `runAsync`:

```text
F1 not wrapped : traceId=null
F2 wrapped     : traceId=trace-abc
F3 thenApplyAsync without executor -> ForkJoinPool.commonPool-worker-1 traceId=null
```

F3: a single `...Async` step that forgets the executor drops the context. The wrapper:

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

In Spring this logic is a `TaskDecorator` attached to a `ThreadPoolTaskExecutor`.

`@Async` is a proxy and only works when called from outside the bean:

| `@Async` trap (needs `@EnableAsync`) | Result |
| --- | --- |
| Calling it from the same class (`this.sendMail()`) | Runs **synchronously**, no warning; same as `@Transactional` ([proxies in Spring](/en/posts/ioc-va-dependency-injection)) |
| `private` or `final` method, or an object you `new`ed | The proxy can't intercept it |
| Returning `void` | Errors only reach the `AsyncUncaughtExceptionHandler`; return `CompletableFuture<T>` instead |
| The caller's transaction | Does **not** follow; the async method gets a new transaction |

::::deep[Ready-made wrappers, the default executor, and catching a self-invoked `@Async`]
| Context | Ready-made |
| --- | --- |
| `SecurityContext` | `DelegatingSecurityContextAsyncTaskExecutor` |
| OpenTelemetry tracing | `Context.taskWrapping(executor)` (section "Where context gets lost" in [distributed tracing](/en/posts/distributed-tracing-opentelemetry)) |
| Several kinds at once | Micrometer Context Propagation, one `ContextSnapshot` |

:::pitfall[`@Async` called from its own class runs synchronously]{level=mid}
`OrderService.place()` calls `this.notifyAsync()`: the log still prints, but the API is slower by exactly the mail-sending time, and the thread name in the log is a Tomcat thread. The reason: an internal call goes straight to the object, not through the proxy. Fix: move the method to another bean and inject it, or use an executor directly. Quick check: log `Thread.currentThread().getName()` inside the async method.
:::

- `@Async` returning `void`: errors go to the `AsyncUncaughtExceptionHandler` (logs by default); return `CompletableFuture<T>` so the caller can handle them.
- `@Transactional` on the async method is a new transaction that can't see the caller's uncommitted data.
- Spring Boot creates `applicationTaskExecutor` (a `ThreadPoolTaskExecutor`, 8 core threads and an unbounded queue by default, tuned via `spring.task.execution.*`). Set `queue-capacity` so overload shows up as rejections instead of growing memory.
- With `spring.threads.virtual.enabled=true` (Boot 3.2+) it uses virtual threads.
- Without Spring Boot and without a declared executor, Spring uses `SimpleAsyncTaskExecutor`: a new thread per call, no limit.
::::

## 8. Virtual threads, blocking code and structured concurrency

**Key idea:** on Java 21, one virtual thread per branch with plain blocking code and plain `try/catch` is often simpler than a CF chain, and just as fast.

```java
try (var vt = Executors.newVirtualThreadPerTaskExecutor()) {
    Future<Profile> p = vt.submit(() -> profileClient.get(id));   // blocking, with a read timeout
    Future<Orders>  o = vt.submit(() -> orderClient.of(id));
    return new Dashboard(p.get(), o.get());                        // readable stack traces
}
```

| Approach | Fits when | Cost |
| --- | --- | --- |
| Virtual threads + blocking | New business code on Java 21 | Still limit concurrency per downstream |
| CF | The API is already async (`HttpClient.sendAsync`, `KafkaTemplate.send`), per-step timeouts, still on Java 17 | Nested callbacks, broken stack traces, wrapped errors |
| Reactive (WebFlux/Reactor) | The whole stack is reactive, you need back-pressure | Don't mix it with blocking code |

**Structured concurrency** (preview, JEP 453 in JDK 21): if one subtask fails, the others are **really cancelled** (interrupted), which `allOf` lacks. Measured with `ShutdownOnFailure`, with the `points` branch failing at 100 ms:

```text
ok profile,orders,points after 504 ms
  profile cancelled (interrupted)
  orders cancelled (interrupted)
error: points down after 102 ms
```

::::deep[Why virtual threads are easier than CF]
CF was born when threads were expensive, so it had to be "non-blocking"; on Java 21 virtual threads are cheap, and as fast as CF (508 vs 506 ms). CF's costs: nested callbacks, broken stack traces, wrapped errors, context you carry by hand; CF also fits when you need per-step composition. Blocking code reads like sequential code: normal debugging and stack traces, exceptions are plain exceptions, ThreadLocals within the same thread just work. Configuring virtual threads, pinning and limiting with a semaphore are covered in [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread). My default: virtual threads + blocking for business code; CF at the edges, where a library hands you a CF.
::::

::::deep[StructuredTaskScope code on JDK 21 and the state of the API]
The scope groups subtasks and closes only when every subtask is done.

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
- Its companion is `ScopedValue` (preview in JDK 21, final in JDK 25, JEP 506): an immutable value bound to a scope and inherited by subtasks. It's the intended replacement for ThreadLocal for context like the user or trace id.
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

- [ ] Run I/O on a dedicated executor; explain where 620 ms vs 103 ms comes from.
- [ ] Pick `thenApply`/`thenCompose`/`thenCombine`/`allOf`/`anyOf` from the shape of the dependency.
- [ ] Unwrap `CompletionException` before checking the error type.
- [ ] `orTimeout` and `cancel(true)` don't free a thread; the real timeout lives in the HTTP/JDBC client.
- [ ] Carry MDC/`SecurityContext` onto an executor; spot an `@Async` method called internally.
- [ ] Java 21: default to virtual threads + blocking; CF at the edges, where a library hands you a CF.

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
