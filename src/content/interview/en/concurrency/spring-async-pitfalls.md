---
title: "What are the pitfalls of @Async in Spring? Why does an @Async method still run synchronously?"
level: mid
access: pro
order: 420
subtopic: async-virtual-threads
tags: [spring, async, proxy]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, threadlocal-leak-context-propagation, executorservice-thread-pool-basics]
---

## Short answer

**`@Async` works through a proxy**, so calling it from the same class (`this.method()`) **bypasses the proxy and runs synchronously**. Other causes: missing `@EnableAsync`, a `private`/`final` method, or an object that isn't a Spring bean. A `void` method that throws leaves **the caller unaware**; the caller's **transaction and `SecurityContext`** **don't follow**, since it runs on another thread.

## 1. Why does `@Async` still run synchronously?

- **Self-invocation**: internal calls skip the proxy. Move the method to another bean.
- **Missing `@EnableAsync`** on a `@Configuration`.
- **`private`/`final` methods, `final` classes**: CGLIB can't override them.
- **Creating the object with `new`** instead of letting Spring inject it.

## 2. Where do exceptions go?

| Return type | Where the error goes |
|---|---|
| `CompletableFuture<T>` | stays in the future; the caller can handle it |
| `void` | the `AsyncUncaughtExceptionHandler` |

```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
    public Executor getAsyncExecutor() { /* a bounded ThreadPoolTaskExecutor */ }
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("async failed {}", method, ex);
    }
}
```

## 3. Does the transaction carry over?

No. Spring transactions are bound to the thread via **ThreadLocal**.
- The `@Async` method runs **outside** the caller's transaction.
- Calling `@Async` inside a transaction: the task may **run before the commit** and read data that isn't there yet.
- **Fix**: `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox.

## 4. Which executor does it run on?

- Spring Boot (3 and 4) auto-creates a `ThreadPoolTaskExecutor`, configured via `spring.task.execution.*`.
- With `spring.threads.virtual.enabled=true` it uses virtual threads.
- Declare **a dedicated, named, bounded executor**, with a `TaskDecorator` to propagate MDC.

## Summary

- `@Async` needs the proxy: no self-invocation, no `private`/`final`.
- `@EnableAsync` is required.
- For `void`, configure an `AsyncUncaughtExceptionHandler`; or return a `CompletableFuture`.
- Transactions and context don't move to the new thread.

## Follow-up questions

- **`@Transactional` and `@Async` on the same method?** A new transaction opens on the async thread, independent of the caller.
- **Use `@Async` for must-complete work?** No (money transfers, critical emails): a crash loses it; use a durable queue.
- **Trap:** "`@Async` on a `private` method still runs asynchronously." The proxy can't intercept private methods.
