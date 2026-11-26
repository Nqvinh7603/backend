---
title: "Describe how an inner class or lambda can cause a memory leak in a backend, and how you would find it?"
level: senior
access: pro
order: 340
tags: [memory-leak, lambda, troubleshooting]
posts: [nested-class-va-lambda]
related: [java-nested-inner-anonymous-classes, lambda-this-and-effectively-final, java-stack-vs-heap-memory]
---

## Short answer

A leak happens when a long-lived object (a static cache, a listener registry, a scheduler, a `ThreadLocal` in a thread pool) holds an inner class or lambda, where the inner class implicitly holds `Outer.this` and the lambda captures `this` or large variables. The outer object and everything it references can then never be collected. Find it by watching the post-Full-GC heap grow, taking a heap dump, and using the dominator tree and "path to GC roots" in Eclipse MAT to see the reference chain from the long-lived object to the culprit.

## Deep dive

A typical case:

```java
@Service
class ReportService {
    private final EventBus bus;           // singleton, lives for the app's lifetime
    void generate(Report report) {        // report holds several MB of data
        bus.register(event -> onProgress(report, event)); // captures report + this
        // never unregistered: every call adds a listener and a report
    }
}
```

After a few days the heap is full of listeners, each holding a large `Report`. Other variants:
- An anonymous `Runnable`/`TimerTask` scheduled repeatedly from a per-request object.
- A `static` map used as a cache with lambdas or inner classes as values, no size limit or TTL.
- A `ThreadLocal` never `remove()`d in a thread pool: the value lives as long as the thread, which lives forever.
- A non-static inner class handed out (an iterator, a callback) that outlives its outer object.

### Investigation workflow

1. Symptom: the heap after each Full GC (the old-gen "floor") keeps rising, GCs get more frequent, eventually OOM.
2. Take a dump: `jcmd <pid> GC.heap_dump /tmp/heap.hprof` or `-XX:+HeapDumpOnOutOfMemoryError`.
3. MAT: Leak Suspects, dominator tree, look for classes with abnormal instance counts (`ReportService$$Lambda`, `Outer$1`), then path to GC roots excluding weak references.
4. Fix: unregister in `finally`/`@PreDestroy`, use a static nested class or capture only the needed data, bounded caches (Caffeine `maximumSize`, `expireAfterWrite`), `ThreadLocal.remove()`.

## Tips & follow-ups

- Senior angle: compare two heap dumps a few hours apart to see what grows, rather than staring at a single dump.
- `WeakReference`/`WeakHashMap` help for listener registries but don't replace explicit lifecycle management.
- Monitor post-GC `jvm_memory_used_bytes` continuously in Grafana and alert on an upward trend.
- **Common misconception:** "Java has a GC, so it can't leak memory." The GC only reclaims unreferenced objects; forgotten references are still leaks.
