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

`@Async` works through a proxy around the bean. Calling `this.method()` skips the proxy, so it runs synchronously. Errors and the transaction don't follow the work across threads either.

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

## 1. Calling through `this` makes `@Async` synchronous

If `@Async` were working, the thread would be called `task-1`, Spring Boot's default prefix. A Tomcat thread name in the log, such as `http-nio-8080-exec-1`, means the email is being sent inside the request, with the user waiting for it.

```java
public void placeOrder() { this.sendEmail(); }   // skips the proxy: runs synchronously
@Async public void sendEmail() { ... }
// fix: move sendEmail into an injected EmailService
```

Still synchronous after moving it? Check that `@EnableAsync` is on, that Spring created the bean, and that the method isn't `private`, `static` or `final`.

## 2. Handling exceptions in `@Async` methods

For a `void` method the exception goes to `AsyncUncaughtExceptionHandler`, which by default only writes a log line. The caller never sees the error, so the email fails and the API still returns 200. If the caller needs the outcome, return `CompletableFuture<T>`; otherwise write your own handler that counts failures and raises an alert.

## 3. Running `@Async` work after the transaction commits

`placeOrder()` saves the order and calls `emailService.sendEmail(orderId)` while its transaction is still open. The other thread doesn't share that transaction, so it may not find the order. Publish an event and listen with `@TransactionalEventListener(phase = AFTER_COMMIT)`, and the email goes out only after the commit. If the app dies right then, the email is still lost; for work you can't lose, use an outbox.

## Follow-up questions

- **Which executor runs it?** Spring Boot preconfigures a `ThreadPoolTaskExecutor`; give each kind of work its own bounded pool.
- **Does `SecurityContext` reach the new thread?** Not by itself; use `DelegatingSecurityContextAsyncTaskExecutor`.
- **Trap:** Changing the return type from `void` to `CompletableFuture` to "make it async". A `void` method can run async already, and a call through `this` stays synchronous whatever it returns.
