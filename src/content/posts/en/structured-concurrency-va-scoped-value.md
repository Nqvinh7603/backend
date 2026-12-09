---
title: "Structured concurrency and ScopedValue: safe parallel calls with virtual threads (Java 21–25)"
description: "Why fan-out with CompletableFuture leaves orphan tasks when one branch fails; StructuredTaskScope in Java 25 (open, fork, join, Joiner, timeout) and how it differs from the Java 21 API; ScopedValue in place of ThreadLocal for request context; what is still a preview, and how to review AI-written code that uses the new APIs."
date: 2026-12-09
area: concurrency
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [structured-concurrency, scoped-value, virtual-threads, java-25, threadlocal]
---

:::summary
```mermaid
flowchart TD
  R["Request: USER = alice"] --> S["StructuredTaskScope.open()"]
  S -->|"fork"| A["Load order"]
  S -->|"fork"| B["Load promotions"]
  B -->|"fails"| X["Cancel the other branch"]
  A --> J["join(): all results or an exception"]
  X --> J
```

- **Structured concurrency**: subtasks live inside one `try` block; when the block exits, every subtask has finished or been cancelled.
- If one branch fails, the scope cancels the rest and `join()` throws `FailedException`; no orphan tasks.
- `StructuredTaskScope` is still a **preview** in Java 25 (JEP 505), and its API is very different from Java 21's.
- **ScopedValue** is final since Java 25 (JEP 506): immutable context bound to a block of code, visible to subtasks in the scope.
- ScopedValue does not flow into an `ExecutorService`; Spring Security and MDC still read `ThreadLocal`.

**Read on if:** your service calls 2–5 APIs in parallel per request, or AI just generated `StructuredTaskScope` code for you to review.
:::

## 1. The problem

An order page calls two services in parallel with `CompletableFuture`: orders and promotions. Promotions fail after 20 ms and the request returns 500 right away. The orders call keeps running for 2 more seconds and holds a connection. At peak, **40%** of the connection pool is held by results nobody reads.

## 2. Key idea

Sequential code already has structure: the caller continues only after the callee returns. **Structured concurrency** applies the same rule to parallel tasks: a subtask never outlives the block that started it. Errors, cancellation and timeouts follow the parent–child tree, and a JSON thread dump shows that same tree.

| | `ExecutorService`, `CompletableFuture` | `StructuredTaskScope` |
| --- | --- | --- |
| One branch fails | others keep running | others are interrupted |
| Parent thread interrupted | subtasks don't notice | subtasks are cancelled too |
| A task lives until | someone remembers `cancel` | the `try` block exits |
| Parent's `ScopedValue` | not visible | visible to subtasks |

### 2.1 How is ScopedValue different from ThreadLocal?

- **`ThreadLocal`**: `set` anywhere, lives until `remove()`. Forget `remove()` and it leaks into the next request on a pooled thread.
- **`ScopedValue`**: `where(KEY, v).run(...)` binds the value for exactly that block; it is gone when the block exits. There is no `set`.
- Need a different value for an inner part? Rebind it with a nested `where`.

### 2.2 When to use it?

| Use when | Don't use when |
| --- | --- |
| Fanning out 2–10 I/O calls per request, needing "all of them" or "the fastest" | Fire-and-forget background jobs |
| Immutable per-request context: user, tenant, trace id | The value must change midway, or move to another thread pool |
| The team accepts `--enable-preview` for structured concurrency | Libraries only read `ThreadLocal` (Spring Security, MDC) |

## 3. In Java

Java 25, run with `--enable-preview`. By default `open()` waits for all branches to succeed; one failure cancels the rest.

```java
static final ScopedValue<User> USER = ScopedValue.newInstance();

OrderPage load(long orderId, User user) throws Exception {
    return ScopedValue.where(USER, user).call(() -> {
        try (var scope = StructuredTaskScope.open(
                Joiner.<Object>awaitAllSuccessfulOrThrow(),
                cf -> cf.withTimeout(Duration.ofSeconds(2)))) {
            var order = scope.fork(() -> orders.find(orderId));         // runs on a virtual thread
            var promo = scope.fork(() -> promos.forUser(USER.get()));   // sees the parent's USER
            scope.join();   // one branch fails: FailedException; over 2 s: TimeoutException
            return new OrderPage(order.get(), promo.get());
        }
    });
}
// order.get() before join(): IllegalStateException "join not called"
```

Other joiners: `anySuccessfulResultOrThrow()` returns the fastest result; `awaitAll()` waits for everything and lets you check `subtask.state()`. Other languages: Kotlin has `coroutineScope`, Go has `errgroup.WithContext`.

## 4. Working with AI

**Hand to AI:** converting `CompletableFuture` fan-outs to `StructuredTaskScope`, and tests for the failure and timeout paths.

**Check in the code AI writes:**

- [ ] The API matches your JDK: Java 25 uses `StructuredTaskScope.open()`; `new StructuredTaskScope.ShutdownOnFailure()` is the Java 21–24 API and does not compile on 25.
- [ ] Build, tests and the run command all pass `--enable-preview`.
- [ ] `fork` and `join` are called on the thread that opened the scope; other threads get `WrongThreadException`.
- [ ] There is a timeout, and the number of parallel branches stays within the narrowest resource (the connection pool).
- [ ] Code that reads a `ScopedValue` doesn't run through an `ExecutorService` or `@Async`, where the value isn't bound.

## 5. Exercises

### Exercise 1: Review a fallback AI wrote

AI says: "moved to structured concurrency; if promotions fail, the page still renders".

```java
try (var scope = StructuredTaskScope.open()) {
    var order = scope.fork(() -> orders.find(id));
    var promo = scope.fork(() -> promos.find(id));
    scope.join();
    return new Page(order.get(), promo.get());
} catch (StructuredTaskScope.FailedException e) {
    return new Page(orders.find(id), null);   // ignore promotion failures
}
```

::::deep[Solution to Exercise 1]
- `FailedException` comes from **any** branch. If orders fail, the fallback calls `orders.find` again and fails again; if promotions fail, orders are called twice.
- No timeout: if promotions hang, the whole request hangs.
- Fix: the optional branch catches its own errors, `fork(() -> promoOrNull(id))`; add `withTimeout`. Or use `Joiner.awaitAll()` and check whether `promo.state()` is `SUCCESS` or `FAILED`.
- Tests: make promotions throw and assert `orders.find` ran once; make orders throw and assert the request fails.
::::

### Exercise 2: The audit log lost the user

After switching from `ThreadLocal` to `ScopedValue`, the line `auditExecutor.submit(() -> audit.log(USER.get()))` throws `NoSuchElementException` on 100% of requests. Why, and how do you fix it?

::::deep[Solution to Exercise 2]
- A `ScopedValue` follows only the thread running the `where` block and subtasks forked in a `StructuredTaskScope`. The `auditExecutor` thread has no binding, so `get()` throws.
- Fix: read the value before submitting, `var u = USER.get(); auditExecutor.submit(() -> audit.log(u));`. Or rebind inside the task: `ScopedValue.where(USER, u).run(...)`.
::::

## Summary

- Subtasks live inside the `try` block; when it exits they are done or cancelled.
- Default `open()`: one failing branch cancels the group and `join()` throws `FailedException`.
- Java 25: structured concurrency is still a preview, ScopedValue is final.
- ScopedValue reaches subtasks of the scope only, not other executors.
- Always set a timeout and cap branches by the narrowest resource.

Read more: [ExecutorService, thread pools and virtual threads](/en/posts/executorservice-va-virtual-thread).

## Useful phrases for interviews

- "With structured concurrency no subtask outlives the request that started it."
- "If one subtask fails, the scope cancels the others, so we don't hold connections for results nobody reads."
- "Structured concurrency is still a preview in Java 25, so the API may change; ScopedValue is final."
- "We pass the tenant as a scoped value, but Spring Security and MDC still need ThreadLocal."
