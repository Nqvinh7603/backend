---
status: hidden
title: "Describe how an inner class or lambda can cause a memory leak in a backend, and how you would find it?"
level: senior
access: pro
order: 350
subtopic: production-troubleshooting
tier: extended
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
  wrong:
    - "This lambda captures `this`, and the static `EventBus` still points to the lambda, so GC cannot collect it."
    - "A lambda that uses `this` or an instance field or method holds `this`; only a non-capturing lambda does not."
    - "GC can handle reference cycles, but here the static `EventBus` is a GC root, so everything stays reachable."
---

## Short answer

A leak happens when **a long-lived object** (a global listener, a static cache) **holds a lambda or inner class** that holds `this` or big data. Find it with a **heap dump**.

```mermaid
flowchart TD
  R["Long-lived object<br/>static cache, registry"] --> L["Lambda / inner class"]
  L -->|"captures this"| O["Service + large data"]
  O --> X["GC can't free it<br/>heap floor keeps rising"]
  X --> D["Heap dump, MAT<br/>path to GC roots"]
```



**3 points to say:**

1. Inner classes hold `Outer.this`, lambdas what they use.
2. Common: listeners, static caches.
3. Fix: unregister, bound caches.

## 1. What do inner classes and lambdas hold?

Like tying a rope to a post: the post (a long-lived object) never leaves, so whatever is tied to it can't leave either.

- **Non-static inner class**: secretly holds `Outer.this` (since JDK 18 `javac` drops it when the class never uses the outer instance).
- **Lambda**: holds what it uses; calling an instance method means holding `this`.
- **Static nested class**: doesn't hold the outer object, so it's safer.

## 2. What does a real case look like?

```java
void generate(Report report) {            // report weighs several MB
  bus.register(e -> onProgress(report, e)); // bus lives for the whole app, holds report + this
  // never unregistered → every call adds one more report
}
```

A few days later the heap is full of listeners, each holding a large `Report`.

## 3. How do you find and fix it?

1. Sign: the heap **after each GC** keeps growing until OOM.
2. Take a dump: `jcmd <pid> GC.heap_dump /tmp/heap.hprof`.
3. Open it in Eclipse MAT: classes with unusual instance counts (`$$Lambda`, `Outer$1`), and their path to a GC root.
4. Fix: unregister in `finally`, bounded caches (Caffeine `maximumSize`), `ThreadLocal.remove()`.

## Follow-up questions

- **Is one heap dump enough?** Comparing two dumps hours apart shows clearly what grows.
- **`WeakReference` for listeners?** Helpful, but no substitute for explicit unregistering.
- **Trap:** "Java has a GC, so it can't leak memory." The GC only frees objects nobody holds; a forgotten reference is still a leak.
