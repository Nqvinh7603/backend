---
title: "Structured concurrency and ScopedValue: safe parallel calls with virtual threads (Java 21–25)"
description: "Promotions fail after 20 ms, yet the order call runs for 2 more seconds and holds a connection. How StructuredTaskScope in Java 25 cleans that up, how far ScopedValue can replace ThreadLocal, and which parts to use today."
date: 2026-12-09
area: concurrency
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [structured-concurrency, scoped-value, virtual-threads, java-25, threadlocal]
---

:::summary
Structured concurrency makes parallel calls finish or be cancelled before you leave the `try` block that started them, so one failing branch doesn't leave the others running for nothing. `ScopedValue` ties a user or tenant to one block of code, and the branches inside see it by themselves. `ScopedValue` is ready to use from Java 25. `StructuredTaskScope` is still a preview up to Java 27, and names in its API have changed between releases.
:::

The order page calls two services in parallel with `CompletableFuture`: the order and the promotions. Promotions fail after 20 ms and the request returns a 500 at once, but the order call runs for 2 more seconds and holds a connection, though nobody will read its result. At peak hours, 40% of the connection pool is held this way. `CompletableFuture` doesn't know the two calls belong to one request, and `cancel` doesn't interrupt the running thread either.

## Calling two services in parallel with StructuredTaskScope

**Whatever starts inside the `try` block has to end before the block closes, so when one branch fails, the other is interrupted.**

This rule is called structured concurrency. Here is the Java 25 version, run with `--enable-preview`:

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

Each `fork` starts a virtual thread. `join()` waits, and the `Joiner` decides how, here by requiring both results:

```mermaid
flowchart TD
  R["Request: USER = alice"] --> S["StructuredTaskScope.open()"]
  S -->|"fork"| A["Load order"]
  S -->|"fork"| B["Load promotions"]
  B -->|"fails"| X["Cancel the other branch"]
  A --> J["join(): all results or an exception"]
  X --> J
```

| Test run | Result |
| --- | --- |
| Promotions fail after 20 ms, the order needs 2 seconds | The order call was interrupted at millisecond 21, and `join()` threw right after |
| The order call hangs for 5 seconds | The whole group was cancelled after 2 seconds |

- Cancelling means interrupting the thread. If code catches `InterruptedException` and ignores it, the scope still has to wait for it.
- Each branch still takes a connection. Fork 50 branches against a pool of 20 and 30 have to wait.

## Passing the current user with ScopedValue instead of ThreadLocal

**A `ScopedValue` is bound for exactly one block and is gone when it ends, so there is no `remove()` to forget as with `ThreadLocal`.**

| | `ThreadLocal` | `ScopedValue` |
| --- | --- | --- |
| Set | `set` at the start of the request | `where(USER, user)` for one block, nest another `where` to change it |
| Clean up | `remove()` at the end, or the next request on that thread sees the old user | Automatic |

Branches started with `fork` see the parent's value. Threads in an `ExecutorService` or `@Async` don't, and reading `USER.get()` there gives `NoSuchElementException: ScopedValue not bound`.

Spring Security and the logging MDC still read `ThreadLocal`, so you can't drop it completely yet. Use `ScopedValue` for context the team defines itself, such as the tenant or current user.

## ScopedValue is final, StructuredTaskScope is still a preview

**You can use `ScopedValue` from Java 25. The `StructuredTaskScope` API has kept changing, so check which JDK the code was written for.**

| JDK | `StructuredTaskScope` |
| --- | --- |
| 21 to 24 | `new StructuredTaskScope.ShutdownOnFailure()` |
| 25 | That line no longer compiles, call `open()` |
| 27 | `join()` throws `ExecutionException` instead of `FailedException`, also on a timeout |
| 28, expected March 2027 | The API is final, unchanged from 27 |

AI tools often mix the APIs of these versions.

On Java 25 without previews, it is better to wait. Until then use an `ExecutorService`: keep each `Future`, set a timeout, and when one branch fails call `cancel(true)` on the others. It is longer and easier to forget, but the connections come back. See the [ExecutorService post](https://steelreed.com/en/posts/executorservice-va-virtual-thread/).

## Exercises

### Exercise 1: Review a fallback in StructuredTaskScope code

The AI says: "moved to structured concurrency; if promotions fail, the page still renders". The code runs on Java 25. Read it and see whether it does what the AI says.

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
`FailedException` can come from either branch. If promotions fail, the page does render, but the order is fetched twice. If the order fails, the fallback calls the very service that just failed. There is also no timeout, so when promotions hang, the page hangs.

Handle the error inside the branch that is allowed to fail: `fork(() -> promoOrNull(id))`, where `promoOrNull` catches the error and returns `null`. Remove the outer `catch` and add `withTimeout`.

You need two tests. Make promotions throw and check that `orders.find` was called only once. Make the order throw and check that the request fails.
::::

### Exercise 2: ScopedValue is not bound in an ExecutorService

After the move from `ThreadLocal` to `ScopedValue`, the line `auditExecutor.submit(() -> audit.log(USER.get()))` throws `NoSuchElementException` on every request. Why, and how do you fix it?

::::deep[Solution to Exercise 2]
The value exists only on the thread running the `where` block and in branches forked from a `StructuredTaskScope` inside it. The `auditExecutor` thread is neither.

Read the value first, then submit the work: `var u = USER.get(); auditExecutor.submit(() -> audit.log(u));`. If the code inside calls `USER.get()` in many places, bind it again within the task: `ScopedValue.where(USER, u).run(...)`.
::::

## Useful phrases for interviews

- "With structured concurrency no subtask outlives the request that started it."
- "If one subtask fails, the scope cancels the others, so we don't hold connections for results nobody reads."
- "Structured concurrency is still a preview in Java 25, so the API may change; ScopedValue is final."
- "We pass the tenant as a scoped value, but Spring Security and MDC still need ThreadLocal."
