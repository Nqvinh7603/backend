---
title: "How does ThreadLocal leak in a thread pool? Why do async logs lose the trace id?"
level: senior
access: pro
order: 340
subtopic: thread-pools
tags: [threadlocal, mdc, thread-pool]
posts: [executorservice-va-virtual-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, java-virtual-threads, executorservice-thread-pool-basics]
---

## Short answer

Pool threads **live a very long time**, so a `ThreadLocal` value that isn't `remove()`d **stays behind**: a memory leak and, worse, **the next request sees the previous request's data** (user, tenant). Conversely, MDC and `SecurityContext` live in the request thread's ThreadLocals, so **work running on an executor thread doesn't have them**: logs lose the trace id. Fix: **always `remove()` in `finally`**, and **capture the context at submit time, then restore it on the worker thread**.

## 1. Why does `ThreadLocal` leak in a thread pool?

- Each thread's `ThreadLocalMap` holds **weak keys but strong values**.
- If the thread never dies, the value is never reclaimed.
- In an app server, a value referencing application classes **keeps the whole classloader alive** across redeploys.

```java
try {
    TenantContext.set(tenant);
    handle(request);
} finally {
    TenantContext.remove();   // mandatory on thread pools
}
```

## 2. Why do async logs lose the trace id?

MDC is a ThreadLocal. A task running on another thread finds **that thread's MDC empty**. Capture it at submit time:

```java
class MdcTaskDecorator implements TaskDecorator {
    public Runnable decorate(Runnable r) {
        Map<String, String> ctx = MDC.getCopyOfContextMap();   // captured on the caller thread
        return () -> {
            if (ctx != null) MDC.setContextMap(ctx);
            try { r.run(); } finally { MDC.clear(); }
        };
    }
}
```

## 3. What do Spring and libraries offer?

- **`ThreadPoolTaskExecutor.setTaskDecorator(...)`** for MDC.
- **`DelegatingSecurityContextExecutor`** for `SecurityContext`.
- **Micrometer Tracing / Context Propagation** (`ContextSnapshot`): handles wrapped executors and Reactor automatically.
- **`CompletableFuture`** with your own executor: wrap that executor too.

## 4. What do virtual threads change?

- **A new thread per task**: no data leaking between requests.
- But **millions of threads**, each holding large ThreadLocals, cost memory.
- **`ScopedValue`** (preview in Java 21, final in Java 25): immutable, bound to a block of code, automatically gone when the block exits.

## Summary

- Pool threads live long: `remove()` ThreadLocals in `finally`.
- Forgetting `remove()`: leaked memory and data leaking between requests.
- Context (MDC, security) doesn't move threads by itself: capture at submit.
- Java 25: `ScopedValue` replaces ThreadLocal for immutable context.

## Follow-up questions

- **Does `InheritableThreadLocal` solve it?** Not for pools: it copies at thread creation, not at task submission.
- **How do you tell the incident story?** "User A saw user B's data" because of a missing `remove()`.
- **Trap:** "Weak keys mean ThreadLocal cleans itself up." Only the key is cleared; the value stays until the thread dies or the map happens to expunge it.
