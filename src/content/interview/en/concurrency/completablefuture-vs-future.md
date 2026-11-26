---
title: "How do Future and CompletableFuture differ? When do you use thenApply, thenCompose and thenApplyAsync?"
level: mid
access: pro
order: 120
tags: [completablefuture, async]
posts: [completablefuture-va-lap-trinh-bat-dong-bo, executorservice-va-virtual-thread]
related: [completablefuture-parallel-calls-timeout, executorservice-thread-pool-basics, java-virtual-threads]
---

## Short answer

A `Future` only lets you get the result by blocking on `get()`. A `CompletableFuture` lets you chain next steps, combine results, and handle errors and timeouts without blocking a thread. `thenApply` maps the value, `thenCompose` is flatMap for when your function returns another CF, and the `...Async` variants push the callback onto an executor instead of running it on the thread that completed the previous stage.

## Deep dive

```java
CompletableFuture<Order> order = supplyAsync(() -> repo.find(id), ioPool);
CompletableFuture<Invoice> inv = order
    .thenApply(Order::total)                       // map: T -> U
    .thenCompose(total -> billing.charge(total))   // returns CF<Invoice>, not CF<CF<..>>
    .orTimeout(2, TimeUnit.SECONDS)
    .exceptionally(ex -> Invoice.failed(ex));
```

**Which thread runs the callback**: `thenApply` runs on the thread that completed the previous stage, or on the calling thread if the CF is already done. `thenApplyAsync` always hands it to the given executor, defaulting to the common pool.

**Where does it run without an executor**: `supplyAsync` defaults to `ForkJoinPool.commonPool()`, shared by the whole JVM, sized at roughly cores − 1, meant for computation. Blocking I/O in it starves every other CF and `parallelStream`. For I/O, always pass your own bounded executor. ForkJoinPool uses work-stealing: each worker has its own deque, and idle workers steal from the tail of others' deques, which suits recursively split computation.

**Errors**: `join()` throws `CompletionException` (unchecked), `get()` throws `ExecutionException` (checked); both wrap the original in `getCause()`. Downstream `exceptionally`/`handle` usually receives a `CompletionException`, so unwrap it before checking the type.

## Tips & follow-ups

- `allOf` returns `CF<Void>`; `join()` each CF to get results. `anyOf` takes the first to finish.
- `cancel(true)` on a CF does not interrupt the running task.
- **Common misconception:** `thenApplyAsync` is always better. It adds a thread hop; use it only when the callback is heavy or must not run on the current thread.
