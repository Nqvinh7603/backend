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
  wrong:
    - "`@Transactional` is about DB transactions and has nothing to do with which thread runs the method."
    - "A `void` method runs async too. The return type only decides whether the caller can get the result and errors."
    - "With a one-thread executor the task queues up, and the caller still returns at once instead of waiting."
---

## Short answer

**`@Async` works through a proxy**: calling `this.method()` in the same class **skips the proxy, so it runs synchronously**. Errors from a `void` method **never reach the caller**, and **the transaction doesn't carry over**.

```mermaid
flowchart TD
  C["Another bean calls"] --> P["@Async proxy"]
  P -->|"submit"| E["Executor<br/>another thread"]
  S["this.method in class"] -->|"skips proxy"| D["Runs synchronously"]
  E --> X["No caller transaction,<br/>no caller context"]
```

**3 points to say:**

1. Call through another bean, not `this`.
2. `void` needs an `AsyncUncaughtExceptionHandler`.
3. The task may run before the commit.

## 1. Why does `@Async` still run synchronously?

Like mailing a letter: only going through the post office (the proxy) gets it delivered for you; handing it to the person next to you skips the post office.

```java
public void placeOrder() { this.sendEmail(); }   // skips the proxy: runs synchronously
@Async public void sendEmail() { ... }
// fix: move sendEmail into an injected EmailService
```

The method must also not be `private`, `static` or `final`, the bean must be created by Spring, and `@EnableAsync` must be on.

## 2. Where do exceptions go?

- A `void` method: the error goes to `AsyncUncaughtExceptionHandler`, which only logs by default.
- For the caller to handle errors, return `CompletableFuture<T>`.

## 3. Does the transaction carry over?

No. The task runs on another thread and may run **before the transaction commits**, so it doesn't see the new data. Use `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox.

## Follow-up questions

- **Which executor runs it?** Spring Boot preconfigures a `ThreadPoolTaskExecutor`; give each kind of work its own bounded pool.
- **Does `SecurityContext` reach the new thread?** Not by itself; use `DelegatingSecurityContextAsyncTaskExecutor`.
- **Trap:** "A `void` method can't run async." It still runs async; the caller just doesn't see its errors.
