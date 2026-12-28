---
title: "CompletableFuture and asynchronous programming in Java"
description: "Three calls in a row take over a second, running them in parallel cuts that in half, and then traffic rises and the whole JVM jams. Which pool to run on, why a thread stays busy after a timeout, and when virtual threads are simpler than CompletableFuture."
date: 2026-11-18
area: concurrency
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [completablefuture, async, forkjoinpool, spring-async, structured-concurrency]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · [2. Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock) · [3. ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread) · **4. CompletableFuture**

:::summary
Parallel calls only wait for the slowest branch, but every branch still occupies a thread. Always pass your own executor to `supplyAsync`, and set the timeout in the HTTP client itself, because `orTimeout` only releases whoever is waiting. For new code on Java 21 or later, plain sequential code on virtual threads is usually easier to read.
:::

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

A dashboard page needs three things: the customer's profile takes 300 ms, the orders 500 ms, the reward points 200 ms. Called one after another, the customer waits 1,013 ms. None of the calls needs another's result, so someone switches to `CompletableFuture.supplyAsync` to run them together. Now it is 506 ms, exactly the slowest branch. Lovely.

Two weeks later, at a busy hour, the page freezes. Other parts of the app that have nothing to do with the dashboard slow down with it.

## Whose threads your branches run on

If `supplyAsync(() -> ...)` isn't told where to run, Java uses `ForkJoinPool.commonPool()`. That pool has as many threads as there are cores, minus one, and the whole JVM shares it. It was made for short computations. Use it to wait on the network, and a few dozen requests take every thread while everyone else queues.

Try 50 calls that each wait 100 ms: on a common pool with 9 threads they take 620 ms, on a separate pool of 16 threads 411 ms, and with one virtual thread per call 103 ms. So always pass an executor as the second argument. Search your code for `Async(`; any place without one needs fixing.

Here is the dashboard again, this time also deciding what may be missing. Without a profile there is nothing to show. Without reward points the page still works, with a note that something is absent.

```java
// io: your own executor (a bounded pool or virtual threads)
List<String> degraded = Collections.synchronizedList(new ArrayList<>());
var p = CompletableFuture.supplyAsync(() -> profileClient.get(id), io);   // required
var o = CompletableFuture.supplyAsync(() -> orderClient.of(id), io)       // client has a read timeout
        .exceptionally(ex -> { degraded.add("orders"); return List.of(); });
var pt = CompletableFuture.supplyAsync(() -> pointsClient.of(id), io)
        .exceptionally(ex -> { degraded.add("points"); return 0; });
return CompletableFuture.allOf(p, o, pt)
        .orTimeout(1, TimeUnit.SECONDS)        // frees the waiter, doesn't stop the tasks
        .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.copyOf(degraded)))
        .join();
```

`exceptionally` sits right after the branch that may be missing. Put it at the end of the whole chain and return `null`, and every error disappears, including your own bugs.

When an error does make it out, it is wrapped in a `CompletionException`. To find out whether it was a timeout or a 404, call `getCause()` before you check the type.

If a step needs the previous step's result, connect them with `thenApply`, and if that next step returns a `CompletableFuture` itself, use `thenCompose` so you don't end up with one nested in another.

## Timed out, and the thread is still busy

The line `orTimeout(1, TimeUnit.SECONDS)` reads as if everything stops after one second. All it does is tell whoever is waiting to stop waiting. The HTTP call underneath is still there, still holding its thread, until the other server answers. If the order service hangs for 30 seconds, your thread is held for 30 seconds, long after the log said timeout.

`cancel(true)` is the same. On an ordinary `Future` it interrupts the running thread. On a `CompletableFuture` it doesn't; it only marks the future as cancelled.

The real timeout belongs in the HTTP client or the JDBC driver. Make that one the shortest, the timeout of the whole API a little longer, and keep both below what your own caller is willing to wait.

## The trace id vanishes from the log

When work moves to another thread, whatever was attached to the old thread stays behind. The trace id in the MDC and the logged-in user in the `SecurityContext` are both of that kind. The logs of the three branches will have no trace id, just when you need to follow one request. With a Spring executor, attach a `TaskDecorator` that copies them across.

Spring's `@Async` has two spots that are easy to forget as well. Call an `@Async` method from inside the same class and it runs sequentially like any other method, because the call doesn't go through the proxy. And if a method returning `void` fails, the caller never hears about it, so return a `CompletableFuture<T>`.

## Since Java 21, I write it sequentially

Chains of `thenCompose` and `exceptionally` were invented so that you don't hold a thread just to wait, because threads were expensive. Virtual threads are cheap, so that reason is much weaker now. Submit three tasks to `Executors.newVirtualThreadPerTaskExecutor()` and call `get()` on each: it measured 508 ms, level with the 506 of `CompletableFuture`. The code reads from top to bottom, and the stack trace points at the right place.

Virtual threads don't limit anything by themselves. A thousand requests coming in means thousands of calls hitting the other service, so add a `Semaphore`. I keep `CompletableFuture` for libraries that already return one, such as `HttpClient.sendAsync`.

One thing worth waiting for is structured concurrency: when one branch fails, the others really are stopped. It is still a preview in JDK 27, and the final version is in JDK 28, expected in March 2027.

## Exercises

### Exercise 1: The 800 ms timeout protects the pool

Requirements: `profile` is mandatory. `orders` and `points` may be missing, each gets at most 800 ms, and on an error or a timeout it returns empty and records its name in `degraded`. An AI gives you the code below and says "the 800 ms timeout protects the pool". Let `orders` hang for 2 seconds and `points` throw a 503. What is wrong with that statement, what is missing from the requirements, and which test shows it?

```java
var p  = CompletableFuture.supplyAsync(Exercise::profile);
var o  = CompletableFuture.supplyAsync(Exercise::orders)
        .orTimeout(800, TimeUnit.MILLISECONDS)
        .exceptionally(ex -> List.of());
var pt = CompletableFuture.supplyAsync(Exercise::points).exceptionally(ex -> 0);
return CompletableFuture.allOf(p, o, pt)
        .thenApply(v -> new Dashboard(p.join(), o.join(), pt.join(), List.of())).join();
```

::::deep[Solution 1]
After 800 ms whoever was waiting can move on, but the thread running `orders` is stuck until second 2. The pool isn't protected at all. Worse, it is the common pool, because none of the three branches passes an executor.

As for the requirements, `degraded` is always empty, so the customer doesn't know the page is incomplete. `points` and `profile` have no time limit of any kind.

Test: make `orders` hang, send 20 requests at once, and after 1 second count the busy threads in the executor. Add a check that `degraded` contains `orders` and `points`.

Fix: use your own executor, set an 800 ms read timeout in the HTTP client, record the branch name in `degraded` inside `exceptionally` as in the example, and put an `orTimeout` on the whole group.
::::

### Exercise 2: One branch fails, stop the group

`allOf` waits for every branch, even if one failed right at the start. You want to report the error immediately and stop working on the rest. An AI offers two ways: write it yourself with `whenComplete` and `cancel(true)`, or use `StructuredTaskScope`. The service runs JDK 21. Which do you choose, and when would you change your mind?

::::deep[Solution 2]
On JDK 21 I would write it myself. `StructuredTaskScope` is still a preview there, and its API changed in later releases, so anything written now has to be rewritten.

Know its limit beforehand: it can report the error immediately, but `cancel(true)` can't stop work that is already running. The other branches carry on until the HTTP client times out, so the client's timeout is what decides when the threads come back.

I would change my mind once on a JDK where structured concurrency is final. Then a failing branch interrupts the others and they really stop, and the code is shorter because there is no `whenComplete` to wire up.
::::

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
