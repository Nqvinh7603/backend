---
title: "What are the pitfalls of @Async in Spring? Why does an @Async method still run synchronously?"
level: mid
access: pro
order: 420
subtopic: async-virtual-threads
tags: [spring, async, proxy]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, threadlocal-leak-context-propagation, executorservice-thread-pool-basics, exception-in-executor-and-async-thread, transactional-self-invocation-rollback-rules]
quiz:
  question: "In `OrderService`, `placeOrder()` calls `this.sendEmail()`, which is `@Async`, and `@EnableAsync` is on. The email still sends synchronously. Why?"
  options:
    - "`@Transactional` is missing, so Spring creates no new thread"
    - "An `@Async` method must return `CompletableFuture` to run async"
    - "The default executor has one thread, so the caller has to wait"
    - "Calling through `this` skips the proxy, so `@Async` is ignored"
  answer: 3
  why: "`@Async` works through a proxy around the bean; `this.method()` inside the same class goes straight to the raw object. A `void` method can still run async; the caller just never sees its errors."
---

## Short answer

**`@Async` works through a proxy**: calling `this.method()` inside the same class **skips the proxy and runs synchronously**. Once it does run async, errors from a `void` method **never reach the caller**, and the caller's **transaction and `SecurityContext`** do not follow to the new thread.

```mermaid
flowchart TD
  C["Another bean calls"] --> P["@Async proxy"]
  P -->|"submit"| E["Executor<br/>another thread"]
  S["this.method in class"] -->|"skips proxy"| D["Runs synchronously"]
  E --> X["No caller transaction,<br/>no caller context"]
```

**3 points to say:**

1. It needs the **proxy**: no self-invocation, no `private`/`final`, **`@EnableAsync`** present, and the object must be a **Spring bean** (not created with `new`).
2. For `void`, configure an **`AsyncUncaughtExceptionHandler`**, or return a **`CompletableFuture`** so the caller can handle errors.
3. **The transaction does not follow**: called inside a transaction, the task may run **before commit**; use `@TransactionalEventListener(AFTER_COMMIT)` or an outbox.

## 1. Why does `@Async` still run synchronously?

`@Async` works through a **proxy**, like `@Transactional`: calling `this.method()` from the same class, or a `private`/`final` method, can't be intercepted, so the method runs synchronously. Fix it by moving the method to another bean. The proxy mechanism is explained in [The @Transactional pitfalls](/en/interview/transactions/transactional-self-invocation-rollback-rules/).

Two more causes specific to `@Async`:
- **Missing `@EnableAsync`** on a `@Configuration`.
- **Creating the object with `new`** instead of letting Spring inject it.

## 2. Where do exceptions go?

Return a `CompletableFuture<T>` and the error stays in the future for the caller to handle. Return `void` and it goes to the `AsyncUncaughtExceptionHandler`, so configure one through `AsyncConfigurer` to at least get a log. Details are in [Where does an exception go in an executor or @Async method](/en/interview/concurrency/exception-in-executor-and-async-thread/).

## 3. Does the transaction carry over?

No. Spring transactions are bound to the thread via **ThreadLocal**.
- The `@Async` method runs **outside** the caller's transaction.
- Calling `@Async` inside a transaction: the task may **run before the commit** and read data that isn't there yet.
- **Fix**: `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox.

## 4. Which executor does it run on?

- Spring Boot (3 and 4) auto-creates a `ThreadPoolTaskExecutor`, configured via `spring.task.execution.*`.
- With `spring.threads.virtual.enabled=true` it uses virtual threads.
- Declare **a dedicated, named, bounded executor**, with a `TaskDecorator` to propagate MDC.

## Follow-up questions

- **`@Transactional` and `@Async` on the same method?** A new transaction opens on the async thread, independent of the caller.
- **Use `@Async` for must-complete work?** No (money transfers, critical emails): a crash loses it; use a durable queue.
- **Trap:** "`@Async` on a `private` method still runs asynchronously." The proxy can't intercept private methods.
