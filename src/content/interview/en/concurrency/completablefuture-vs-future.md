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
  wrong:
    - "`thenApply` does not flatten: it wraps whatever the function returns. Flattening is what `thenCompose` does."
    - "`thenApply` accepts a function returning any type, and a future is just another value. The code compiles."
    - "`thenApply` waits for nothing and always returns a `CompletableFuture`, never a bare value."
---

## Short answer

**`Future`** only gives you the result by **blocking on `get()`**. **`CompletableFuture`** lets you **chain steps, combine results and handle errors** without blocking a thread.

```mermaid
flowchart TD
  A["supplyAsync<br/>load user"] -->|"thenCompose: fn returns CF"| B["Call order service"]
  B -->|"thenApply: fn returns value"| C["Map to DTO"]
  C -->|"exceptionally"| D["Fallback value"]
  C --> E["join: final result"]
```

**3 points to say:**

1. `thenApply` is map, `thenCompose` is flatMap.
2. With no executor it runs on the common pool.
3. `join()` wraps errors in `CompletionException`.

## 1. How do they differ?

Like ordering a cake: `Future` means standing at the counter until it's ready; `CompletableFuture` means leaving your number, and the cake gets boxed, delivered and you get a call.

```java
CompletableFuture.supplyAsync(() -> loadUser(id), pool)
    .thenApply(User::email)               // transform the result
    .exceptionally(e -> "unknown")        // default on error
    .thenAccept(this::send);
```

## 2. `thenApply` vs `thenCompose`?

| Method | Function returns | Result |
|---|---|---|
| `thenApply` | a value `U` | `CF<U>` |
| `thenApply` with a CF-returning function | `CF<U>` | `CF<CF<U>>`, nested |
| `thenCompose` | `CF<U>` | `CF<U>`, flat |

## 3. Where does it run with no executor?

On `ForkJoinPool.commonPool()`, shared by the whole application. I/O work (APIs, databases) must get its own executor, or it clogs the shared pool.

## Follow-up questions

- **Combining many futures?** `allOf` waits for all, `anyOf` takes the first to finish.
- **What do the `...Async` versions change?** The callback runs on an executor instead of the thread that finished the previous step.
- **Trap:** "`getUser(id).thenApply(u -> getOrders(u))` gives `CF<List<Order>>`." It gives `CF<CF<List<Order>>>`; use `thenCompose`.
