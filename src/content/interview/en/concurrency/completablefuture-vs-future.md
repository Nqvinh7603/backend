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

To get a `Future`'s result, a thread has to wait in `get()`. `CompletableFuture` lets you chain steps, combine results and handle errors without blocking a thread.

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

## 1. Chaining async steps with `CompletableFuture`

With a `Future` you submit `loadUser` and call `get()`, and the calling thread sits idle until the database answers. With a `CompletableFuture` you declare the next steps up front and go do something else:

```java
CompletableFuture.supplyAsync(() -> loadUser(id), pool)
    .thenApply(User::email)               // transform the result
    .exceptionally(e -> "unknown")        // default on error
    .thenAccept(this::showEmail);
```

If `loadUser` throws, `thenApply` is skipped and `exceptionally` returns `"unknown"`, so the last step always has a string to show.

## 2. When to use `thenApply` and `thenCompose`

`User::email` returns a `String`, so `thenApply` is enough. Calling `getOrders(u)` next is different, because it returns `CompletableFuture<List<Order>>`. `thenApply` wraps that as is, giving `CompletableFuture<CompletableFuture<List<Order>>>`, and you have to unwrap twice to reach the orders.

`thenCompose` removes the inner layer for you and gives `CompletableFuture<List<Order>>`. Look at what your function returns: a plain value means `thenApply`, a future means `thenCompose`.

## 3. `thenApplyAsync` and the callback's thread

`thenApply` runs on whichever thread finished the previous step, or on the calling thread if that step was already done. That's fine for converting a type or reading a field. If the callback is heavy or does I/O, use `thenApplyAsync(fn, pool)` to move it to your own pool.

Leave out `pool` and the work lands on `ForkJoinPool.commonPool()`, which the whole application shares and which has roughly as many threads as cores. A few slow API calls there are enough to stall parallel streams elsewhere.

## Follow-up questions

- **How do you combine several futures?** `allOf` waits for all of them, `anyOf` takes the first to finish.
- **How do `get()` and `join()` differ?** `get()` throws checked exceptions, with the error inside `ExecutionException`; `join()` throws unchecked.
- **Trap:** Calling `join()` right after each `supplyAsync` makes the work run one by one again. Create all the futures first, then `join`.
