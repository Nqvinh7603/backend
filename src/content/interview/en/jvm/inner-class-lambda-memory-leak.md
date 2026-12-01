---
title: "Describe how an inner class or lambda can cause a memory leak in a backend, and how you would find it?"
level: senior
access: pro
order: 320
subtopic: production-troubleshooting
tags: [memory-leak, lambda, troubleshooting]
posts: [nested-class-va-lambda]
related: [java-nested-inner-anonymous-classes, lambda-this-and-effectively-final, java-stack-vs-heap-memory]
quiz:
  question: "Every new `ReportJob` registers `e -> this.handle(e)` on a static `EventBus` and never unregisters. What is the result?"
  options:
    - "The `EventBus` holds the lambda, which holds `this`, so jobs are never freed"
    - "GC collects the lambda when the job ends, since lambdas hold no references"
    - "Only anonymous classes hold `this`; lambdas never do"
    - "GC detects the reference cycle and collects both"
  answer: 0
  why: "A lambda holds what it captures, here `this`; once a long-lived static object holds it, the job never becomes unreachable. Fix it by unregistering; find it with a heap dump and the path to GC roots."
---

## Short answer

A leak happens when **a long-lived object** (static cache, listener registry, scheduler, `ThreadLocal` in a pool) **holds a lambda or inner class**, which in turn holds `this` or large data. Find it with a **heap dump** and the **path to GC roots** in Eclipse MAT.

```mermaid
flowchart TD
  R["Long-lived object<br/>static cache, registry"] --> L["Lambda / inner class"]
  L -->|"captures this"| O["Service + large data"]
  O --> X["GC can't free it<br/>heap floor keeps rising"]
  X --> D["Heap dump, MAT<br/>path to GC roots"]
```

**3 points to say:**

1. A **non-static inner class** holds **`Outer.this`**; a **lambda** holds whatever it **captures**.
2. Usual sources: **listeners**, repeating tasks, **static caches**, **`ThreadLocal`**; find it via **heap dump → dominator tree → path to GC roots**.
3. Fix with a **clear lifecycle**: unregister, **bound the cache**, `ThreadLocal.remove()`.

## 1. What do inner classes and lambdas hold?

- **Non-static inner class**: always holds a hidden `Outer.this`.
- **Lambda**: holds only what it captures (uses), but calling an instance method captures `this`.
- **Static nested class**: holds no outer reference, safer.

## 2. What does a real case look like?

```java
@Service
class ReportService {
    private final EventBus bus;                // singleton, lives for the whole app
    void generate(Report report) {             // report weighs a few MB
        bus.register(event -> onProgress(report, event));  // captures report + this
        // never unregistered: every generate adds one listener + one report
    }
}
```

A few days later the heap is full of listeners, each holding a large `Report`.

## 3. What other variants are there?

- **Repeating tasks**: an anonymous `Runnable`/`TimerTask` scheduled from a per-request object.
- **Unbounded static cache**: a `static` map with lambdas/inner classes as values, no `maximumSize`, no TTL.
- **`ThreadLocal` without `remove()`**: the value lives as long as the thread, and pool threads live forever.
- **Inner class handed out**: an iterator or callback that outlives the outer object.

## 4. How do you investigate?

1. **Symptom**: the heap after each Full GC (the old gen "floor") keeps rising, GC runs more often, finally OOM.
2. **Take a dump**: `jcmd <pid> GC.heap_dump /tmp/heap.hprof` or enable `-XX:+HeapDumpOnOutOfMemoryError`.
3. **Analyze in MAT**: Leak Suspects, dominator tree; look for classes with abnormal instance counts (`ReportService$$Lambda`, `Outer$1`); open path to GC roots excluding weak references.
4. **Fix**: unregister in `finally`/`@PreDestroy`; use a static nested class or capture only what you need; bounded caches (Caffeine `maximumSize`, `expireAfterWrite`); `ThreadLocal.remove()`.

## Follow-up questions

- **Is one heap dump enough?** Compare two dumps a few hours apart to see what grows; clearer than one dump.
- **Can `WeakReference`/`WeakHashMap` handle listeners?** They help, but don't replace explicit lifecycle management.
- **How do you catch it early?** A Grafana metric of `jvm_memory_used_bytes` after GC, alerting on an upward trend.
- **Trap:** "Java has a GC, so it can't leak memory." The GC only frees unreachable objects; a forgotten reference is still a leak.
