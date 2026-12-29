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

The order page needs two things, the order and the promotions, so the code calls two services in parallel with `CompletableFuture`. Promotions fail after 20 ms and the request returns a 500 at once. For the customer, the request ends there.

On the server, the order call keeps running for 2 more seconds and holds a connection, though nobody will read its result. At peak hours, 40% of the connection pool is held this way. `CompletableFuture` doesn't know that the two calls belong to one request, so when one fails, the other doesn't stop. Calling `cancel` doesn't interrupt the running thread either.

## Calling two services in parallel with StructuredTaskScope

Sequential code doesn't have this problem, because the caller only continues when the function it called is done. Structured concurrency applies that rule to parallel code: whatever starts inside the `try` block has to end before the block closes. This is the Java 25 version, run with `--enable-preview`:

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

Each `fork` starts a virtual thread. `join()` waits, and the `Joiner` decides how. The one here needs both results, and as soon as one branch fails it interrupts the other.

```mermaid
flowchart TD
  R["Request: USER = alice"] --> S["StructuredTaskScope.open()"]
  S -->|"fork"| A["Load order"]
  S -->|"fork"| B["Load promotions"]
  B -->|"fails"| X["Cancel the other branch"]
  A --> J["join(): all results or an exception"]
  X --> J
```

I tried it with promotions failing after 20 ms and an order call that needs 2 seconds. The order call was interrupted at millisecond 21, and `join()` threw right after. With an order call that hangs for 5 seconds, the whole group was cancelled when the 2 seconds were up.

Cancelling here means interrupting the thread. If some code catches `InterruptedException`, ignores it and carries on, the scope still has to wait for it before it can close. And each branch takes a connection as usual, so if you fork 50 branches against a pool of 20 connections, 30 of them have to wait.

## Passing the current user with ScopedValue instead of ThreadLocal

In the code above, `promos.forUser(USER.get())` gets the user although nobody passed it as a parameter. Until now that was the job of `ThreadLocal`: `set` at the start of the request, `remove()` at the end. Forget `remove()`, and the next request on that thread sees the previous request's user.

`ScopedValue` has no `set`. `where(USER, user)` binds the value for exactly the block that goes with it, and it is gone when the block ends, so you don't need to call `remove()`. If a small part needs a different value, nest another `where` inside. Branches started with `fork` see the parent's value by themselves.

Threads in an ordinary thread pool don't see it. Submit work to an `ExecutorService` or call an `@Async` method, read `USER.get()` in there, and you get `NoSuchElementException: ScopedValue not bound`. Spring Security and the logging MDC still read `ThreadLocal` too, so you can't drop `ThreadLocal` completely yet. I use `ScopedValue` for context the team defines itself, such as the tenant or current user, and leave the libraries as they are.

## ScopedValue is final, StructuredTaskScope is still a preview

`ScopedValue` has been final since Java 25, so you can use it today.

The `StructuredTaskScope` API has kept changing between releases. Java 21 to 24 used `new StructuredTaskScope.ShutdownOnFailure()`; on 25 that line no longer compiles and you call `open()`. In Java 27, `join()` throws `ExecutionException` instead of `FailedException`, and does the same on a timeout. The API is now final in JDK 28, expected in March 2027, unchanged from 27. AI tools often mix the APIs of these versions, so the first thing to check in a review is which JDK the code was written for.

If your service runs Java 25 and you don't want previews turned on, I would wait. Until then, go through an `ExecutorService`, keep each `Future`, set a timeout, and when one branch fails call `cancel(true)` on the others. It is longer and easier to forget, but the connections come back. The [ExecutorService post](https://steelreed.com/en/posts/executorservice-va-virtual-thread/) has the background for this.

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
