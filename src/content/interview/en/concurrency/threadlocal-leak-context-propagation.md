---
title: "How does ThreadLocal leak in a thread pool? Why do async logs lose the trace id?"
level: senior
access: pro
order: 160
tags: [threadlocal, mdc, thread-pool]
posts: [executorservice-va-virtual-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, java-virtual-threads, executorservice-thread-pool-basics]
---

## Short answer

Pool threads live for a long time, so a `ThreadLocal` value that isn't `remove()`d stays behind: a memory leak and, worse, the next request sees the previous request's data (user, tenant). The reverse problem: MDC and `SecurityContext` live in the request thread's ThreadLocals, so work running on an executor thread doesn't have them and logs lose the trace id. Fix: always `remove()` in `finally`, and capture context at submit time and restore it on the worker thread.

## Deep dive

**The leak**: each thread's `ThreadLocalMap` holds weak keys but strong values. As long as the thread lives, the value isn't collected. In app servers, a value referencing application classes also pins the classloader across redeploys.

```java
try {
  TenantContext.set(tenant);
  handle(request);
} finally {
  TenantContext.remove(); // mandatory on pooled threads
}
```

**Propagating context to another thread**:

```java
class MdcTaskDecorator implements TaskDecorator {
  public Runnable decorate(Runnable r) {
    Map<String, String> ctx = MDC.getCopyOfContextMap();   // captured on the caller
    return () -> {
      if (ctx != null) MDC.setContextMap(ctx);
      try { r.run(); } finally { MDC.clear(); }
    };
  }
}
```

- Spring: `ThreadPoolTaskExecutor.setTaskDecorator(...)`; `DelegatingSecurityContextExecutor` for `SecurityContext`.
- Micrometer Tracing / Context Propagation (`ContextSnapshot`) handles wrapped executors and Reactor.
- `CompletableFuture` with your own executor needs that executor wrapped as well.

**Virtual threads**: one new thread per task, so no cross-request leaks, but millions of threads each holding large ThreadLocals cost memory. `ScopedValue` (preview in Java 21, final in Java 25) is the immutable alternative, bound to a block of code and automatically gone when the block exits.

## Tips & follow-ups

- `InheritableThreadLocal` doesn't fix pools: it copies when the thread is created, not when a task is submitted.
- Senior signal: tell a real incident like "user A saw user B's data" caused by a missing `remove()`.
- **Common misconception:** weak keys mean ThreadLocal cleans itself up. Only the key is cleared; the value stays until the thread dies or the map happens to expunge it.
