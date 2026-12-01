---
title: "How do Future and CompletableFuture differ? When do you use thenApply, thenCompose and thenApplyAsync?"
level: mid
access: pro
order: 410
subtopic: async-virtual-threads
tags: [completablefuture, async]
posts: [completablefuture-va-lap-trinh-bat-dong-bo, executorservice-va-virtual-thread]
related: [completablefuture-parallel-calls-timeout, executorservice-thread-pool-basics, java-virtual-threads]
quiz:
  question: "`getUser(id)` returns `CompletableFuture<User>`, and `getOrders(u)` returns `CompletableFuture<List<Order>>`. What type does `getUser(id).thenApply(u -> getOrders(u))` have?"
  options:
    - "`CompletableFuture<List<Order>>`, Java flattens it for you"
    - "Compile error, because `thenApply` rejects functions that return a future"
    - "`List<Order>`, because `thenApply` waits for the inner future"
    - "`CompletableFuture<CompletableFuture<List<Order>>>`"
  answer: 3
  why: "`thenApply` is map, so it wraps whatever the function returns, even a future. To get `CompletableFuture<List<Order>>`, use `thenCompose`, which is flatMap."
---

## Short answer

**`Future`** only lets you get the result by **blocking on `get()`**; **`CompletableFuture`** (CF) lets you **chain steps, combine results, handle errors and timeouts** without blocking a thread. **`thenApply` is map**, **`thenCompose` is flatMap**, and the **`...Async`** variants push the callback to an executor.

```mermaid
flowchart TD
  A["supplyAsync<br/>load user"] -->|"thenCompose: fn returns CF"| B["Call order service"]
  B -->|"thenApply: fn returns value"| C["Map to DTO"]
  C -->|"exceptionally"| D["Fallback value"]
  C --> E["join: final result"]
```

**3 points to say:**

1. **`Future`** only has a **blocking `get()`**; **CF** chains, combines (`allOf`), and handles errors and timeouts **without blocking**.
2. **`thenApply` = map** (fn returns a value), **`thenCompose` = flatMap** (fn returns a CF, avoids `CF<CF<U>>`); `...Async` runs the callback on an executor.
3. Without an executor it runs on **`ForkJoinPool.commonPool()`**: I/O work needs a **dedicated executor**; `join()` throws `CompletionException`, so unwrap it.

## 1. How do you chain steps?

```java
CompletableFuture<Order> order = supplyAsync(() -> repo.find(id), ioPool);
CompletableFuture<Invoice> inv = order
    .thenApply(Order::total)                       // map: T -> U
    .thenCompose(total -> billing.charge(total))   // returns CF<Invoice>, not CF<CF<..>>
    .orTimeout(2, TimeUnit.SECONDS)
    .exceptionally(ex -> Invoice.failed(ex));
```

## 2. How do `thenApply`, `thenCompose`, `thenApplyAsync` differ?

| Method | The function returns | The callback runs on |
|---|---|---|
| `thenApply` | a value `U` | the thread that completed the previous step, or the caller if the CF is already done |
| `thenCompose` | a `CompletableFuture<U>` | same as `thenApply` |
| `thenApplyAsync` | a value `U` | the given executor, the common pool by default |

## 3. Where does it run without an executor?

- `supplyAsync` defaults to **`ForkJoinPool.commonPool()`**, shared JVM-wide with about (cores − 1) threads, meant for **computation**.
- **Blocking I/O** there clogs every other CF and `parallelStream`.
- For I/O **always pass a dedicated bounded executor**.

ForkJoinPool uses **work-stealing**: each worker has its own deque, and idle workers take tasks from the tail of others' deques; it suits recursively split computation.

## 4. How are errors wrapped?

| How you get it | Throws | Kind |
|---|---|---|
| `join()` | `CompletionException` | unchecked |
| `get()` | `ExecutionException` | checked |

Both wrap the original error in `getCause()`. A later `exceptionally`/`handle` usually receives a `CompletionException`, so **unwrap before checking the error type**.

## Follow-up questions

- **Combining many CFs?** `allOf` returns `CF<Void>`, so `join()` each CF for its result; `anyOf` takes the first to finish.
- **Does `cancel(true)` stop a running task?** No, it doesn't interrupt the task.
- **Trap:** "`thenApplyAsync` is always better." It adds a thread hop; use it only when the callback is heavy or must not run on the current thread.
