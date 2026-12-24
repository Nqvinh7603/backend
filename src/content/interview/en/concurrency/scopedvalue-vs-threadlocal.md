---
title: "How does ScopedValue in Java 25 differ from ThreadLocal, and when should you switch?"
level: mid
access: pro
order: 510
subtopic: java-25-concurrency
tags: [scoped-value, threadlocal, java-25, virtual-thread]
posts: [structured-concurrency-va-scoped-value, executorservice-va-virtual-thread]
related: [threadlocal-leak-context-propagation, java-virtual-threads, structured-concurrency-structuredtaskscope]
quiz:
  question: "A filter runs `ScopedValue.where(USER, u).run(chain)`. Inside the request, code calls `executor.submit(() -> USER.get())` on a plain thread pool. What happens?"
  options:
    - "The task sees `u` because a ScopedValue flows to every thread"
    - "The task sees a value left over from an earlier request on that pool"
    - "`USER.get()` throws `NoSuchElementException` because that thread has no binding"
    - "It doesn't compile: ScopedValue only works on virtual threads"
  answer: 2
  why: "A ScopedValue has a value only inside the `where(...).run` block and in subtasks forked by a StructuredTaskScope. A plain pool thread has no binding, so `get()` throws; nothing is left over as with ThreadLocal."
  wrong:
    - "The binding is inherited only by subtasks forked in a `StructuredTaskScope`, not by plain pool threads."
    - "The binding ends when `run` returns and was never attached to the pool thread, so nothing can be left over."
    - "ScopedValue works on platform threads too. A missing binding is a runtime error, not a compile error."
---

## Short answer

A **ScopedValue** binds an **immutable** value to **a block of code**; it's gone when the block ends. A **ThreadLocal** belongs to the **thread** and lives until `remove()`.

| | `ThreadLocal` | `ScopedValue` (Java 25) |
| --- | --- | --- |
| Bind | `set()` anywhere | `where(K, v).run(...)` |
| Ends | on `remove()` | when the block ends |
| Change midway | yes | no, only rebind in a nested block |
| Other threads | no (except Inheritable) | only subtasks of a `StructuredTaskScope` |

**3 points to say:**

1. You can't forget `remove()`, so nothing leaks into the next request.
2. Subtasks inherit it cheaply, with no map copy like `InheritableThreadLocal`.
3. Final since Java 25 (JEP 506).

## 1. How do you write it?

Like a visitor badge in an office building: once you walk out the door, the badge stops working.

```java
static final ScopedValue<User> USER = ScopedValue.newInstance();

ScopedValue.where(USER, user).run(() -> handle(req));
USER.get();      // inside the block: user; outside: NoSuchElementException
USER.orElse(ANONYMOUS);
```

## 2. When should you switch?

- **Switch**: your own context that is read often and never changes: user, tenant, trace id.
- **Keep ThreadLocal**: Spring Security (`SecurityContextHolder`) and logback's MDC still read ThreadLocal.
- **Keep ThreadLocal**: per-thread caches such as `SimpleDateFormat`; a ScopedValue has nowhere to cache.

## Follow-up questions

- **Does a task in an `ExecutorService` see the value?** No. Read it first and pass it in, or rebind inside the task.
- **Need a different value for an inner part?** Call `where` in a nested block; the old value comes back after it.
- **Trap:** "ScopedValue is the new ThreadLocal and replaces it everywhere." Libraries that read ThreadLocal still need ThreadLocal.
