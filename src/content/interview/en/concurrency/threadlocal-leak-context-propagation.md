---
title: "How does ThreadLocal leak in a thread pool? Why do async logs lose the trace id?"
level: senior
access: pro
order: 350
subtopic: thread-pools
tags: [threadlocal, mdc, thread-pool]
posts: [executorservice-va-virtual-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, java-virtual-threads, executorservice-thread-pool-basics]
quiz:
  question: "A filter puts the user into a `ThreadLocal` at the start of each request but never calls `remove()`. The server uses a thread pool. What is the biggest risk?"
  options:
    - "None: a `ThreadLocal` clears itself when the request ends"
    - "Only a small memory leak; data never leaks to other requests"
    - "Requests get slower because a `ThreadLocal` locks its thread"
    - "A later request on the same thread may see the previous user"
  answer: 3
  why: "Pool threads live long and are reused, so the `ThreadLocal` value is still there for the next request: data leaks and memory leaks. Always `remove()` in `finally`."
---

## Short answer

Pool threads **live a very long time**, so a `ThreadLocal` that is never `remove()`d **stays behind**: a memory leak, and **the next request sees the previous request's data**. Conversely, MDC and `SecurityContext` live in the request thread's ThreadLocal, so **work running on an executor does not have them**: logs lose the trace id.

```mermaid
flowchart TD
  R1["Request A sets user"] --> T["Long-lived pool thread"]
  T -->|"forgot remove"| R2["Request B sees user A"]
  M["MDC on request thread"] -->|"submit to executor"| E["Worker thread: empty MDC"]
  E -->|"TaskDecorator copies, restores"| OK["Logs keep trace id"]
```

**3 points to say:**

1. A ThreadLocal in a pool must be **`remove()`d in `finally`**: forgetting it **leaks memory** and **leaks data between requests** (user, tenant).
2. Context (MDC, `SecurityContext`) **does not move to another thread by itself**: **capture it at submit time and restore it on the worker**, e.g. with a `TaskDecorator`.
3. Java 25: **`ScopedValue`** replaces ThreadLocal for immutable context.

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

## Follow-up questions

- **Does `InheritableThreadLocal` solve it?** Not for pools: it copies at thread creation, not at task submission.
- **How do you tell the incident story?** "User A saw user B's data" because of a missing `remove()`.
- **Trap:** "Weak keys mean ThreadLocal cleans itself up." Only the key is cleared; the value stays until the thread dies or the map happens to expunge it.
