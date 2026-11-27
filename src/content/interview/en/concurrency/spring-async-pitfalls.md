---
title: "What are the pitfalls of @Async in Spring? Why does an @Async method still run synchronously?"
level: mid
access: pro
order: 130
tags: [spring, async, proxy]
posts: [completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-vs-future, threadlocal-leak-context-propagation, executorservice-thread-pool-basics]
---

## Short answer

`@Async` works through a proxy, so calling it from the same class (`this.method()`) bypasses the proxy and runs synchronously. Other causes: missing `@EnableAsync`, a `private`/`final` method, or an object that isn't a Spring bean. If a `void` method throws, the caller never knows; the error goes to `AsyncUncaughtExceptionHandler`. The caller's transaction and `SecurityContext` don't follow either, because the work runs on another thread.

## Deep dive

**Why it runs synchronously**:
- Self-invocation: internal calls skip the proxy. Move the method to another bean.
- No `@EnableAsync` on a `@Configuration` class.
- Method isn't `public`, or it's `final`, or the class is `final` (CGLIB can't override it).
- The object was created with `new` instead of being injected.

**Exceptions**: with a `CompletableFuture<T>` return type the error lives in the future and the caller can handle it. With `void`, configure a handler so you at least get logs and metrics:

```java
@Configuration @EnableAsync
class AsyncConfig implements AsyncConfigurer {
  public Executor getAsyncExecutor() { /* bounded ThreadPoolTaskExecutor */ }
  public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
    return (ex, method, params) -> log.error("async failed {}", method, ex);
  }
}
```

**Transactions**: Spring binds transactions to the thread via ThreadLocal, so an `@Async` method runs outside the caller's transaction. If you call `@Async` inside a transaction, the task may run before the commit and read data that isn't there yet. Use `@TransactionalEventListener(phase = AFTER_COMMIT)` or an outbox.

**Executor**: Spring Boot (3 and 4) auto-configures a `ThreadPoolTaskExecutor` (`spring.task.execution.*`); with `spring.threads.virtual.enabled=true` it uses virtual threads. Declare a dedicated, named, bounded executor with a `TaskDecorator` to propagate MDC.

## Tips & follow-ups

- Follow-up: "`@Transactional` and `@Async` on the same method?" → a new transaction is opened on the async thread, independent of the caller.
- Don't use `@Async` for work that must complete (moving money, critical emails): a crash loses it. Use a durable queue.
- **Common misconception:** `@Async` on a `private` method still runs asynchronously. The proxy can't intercept private methods.
