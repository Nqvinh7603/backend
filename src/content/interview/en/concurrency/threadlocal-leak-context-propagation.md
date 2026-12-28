---
title: "How does ThreadLocal leak in a thread pool? Why do async logs lose the trace id?"
level: senior
access: max
order: 360
subtopic: thread-pools
tier: extended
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
  wrong:
    - "A `ThreadLocal` has no idea what a request is. The value lives as long as the thread, and pool threads do not end."
    - "The memory leak is the mild part. The old value stays on the thread, so `get()` in a later request returns the earlier user."
    - "A `ThreadLocal` is just a per-thread slot with no lock involved, so it does not slow requests."
---

## Short answer

Pool threads are reused, so a `ThreadLocal` you forget to `remove()` leaks into the next request and holds memory. Going the other way, a trace id doesn't move to another thread by itself.

```mermaid
flowchart TD
  R1["Request A sets user"] --> T["Long-lived pool thread"]
  T -->|"forgot remove"| R2["Request B sees user A"]
  M["MDC on request thread"] -->|"submit to executor"| E["Worker thread: empty MDC"]
  E -->|"TaskDecorator copies, restores"| OK["Logs keep trace id"]
```

**3 points to say:**

1. `remove()` in `finally`.
2. Capture context at submit, restore it on the worker.
3. Java 25: `ScopedValue` for immutable context.

## 1. Without `remove()`, request B reads request A's user

A filter puts user A into `CURRENT_USER` on thread `http-nio-8080-exec-3`, and the response goes out without clearing it. Later Tomcat gives that same thread to request B. If B hits a public endpoint that never sets a user, `CURRENT_USER.get()` returns user A.

```java
try {
    CURRENT_USER.set(user);
    chain.doFilter(req, res);
} finally {
    CURRENT_USER.remove();   // without this, the next request sees the old user
}
```

The GC can't free the old value either, because the thread is alive and still holds it.

## 2. The MDC is empty when a task runs on an executor

The controller's log line has a trace id, and the one inside the `@Async` method has none. The MDC and `SecurityContext` live in the request thread's `ThreadLocal`, while the task runs on another thread.

In Spring, write a `TaskDecorator` that captures the MDC at submit, restores it on the worker and clears it afterwards. Spring also ships `ContextPropagatingTaskDecorator`, built on Micrometer Context Propagation, which carries over every registered context.

## 3. Virtual threads and `ScopedValue` in Java 25

Each task gets a new virtual thread, so nothing is left over from the previous task. In exchange, 10,000 threads each holding a 100 KB buffer in a `ThreadLocal` take about 1 GB. `ScopedValue` binds a value to a stretch of code; when that code finishes the value is gone, with no `remove()` needed.

## Follow-up questions

- **Does `InheritableThreadLocal` solve it?** No, it copies only when a thread is created, and a pool reuses old threads.
- **Why does a redeploy leak memory?** A value left on a thread holds the old application's classes, so its classloader can't be freed.
- **Trap:** Calling `remove()` at the end of the method without `finally`. Any request that throws skips that line, and the old user stays on the thread.
