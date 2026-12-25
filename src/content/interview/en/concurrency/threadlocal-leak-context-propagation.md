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

Pool threads **live a long time**, so a `ThreadLocal` without `remove()` **stays around** for the next request: a memory leak and **leaked data**. The other way round, context like a trace id **doesn't move to other threads by itself**.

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

## 1. Why does a `ThreadLocal` leak in a pool?

Like a hotel wardrobe: the last guest forgot their things, and the next guest finds them.

```java
try {
    CURRENT_USER.set(user);
    chain.doFilter(req, res);
} finally {
    CURRENT_USER.remove();   // without this, the next request sees the old user
}
```

## 2. Why do async logs lose the trace id?

MDC and `SecurityContext` live in the request thread's `ThreadLocal`. A task on an executor runs on another thread, so they're missing.

- Spring: a `TaskDecorator` captures the MDC at submit and restores it on the worker.
- Micrometer Context Propagation does this for many libraries.

## 3. What do virtual threads change?

Each task gets a new thread, so fewer "previous guest" leaks, but with thousands of threads large `ThreadLocal`s cost memory. `ScopedValue` (Java 25) binds a value to a scope and ends with it.

## Follow-up questions

- **Does `InheritableThreadLocal` solve it?** It copies only when a thread is created; pools reuse threads, so it's wrong.
- **Leaks on redeploy?** The value holds the old app's classes, so its classloader can't be freed.
- **Trap:** "A `ThreadLocal` clears itself when the request ends." Pool threads don't die, so the value stays.
