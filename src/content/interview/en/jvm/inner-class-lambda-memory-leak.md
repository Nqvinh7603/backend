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

A leak happens when a long-lived object (a global listener, a static cache) holds a lambda or inner class that in turn holds `this` or large data. Find it with a heap dump, fix it by unregistering.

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

## 1. A listener that is never unregistered keeps every `Report`

`generate(report)` finishes and returns, yet the `Report` stays in the heap. The lambda registered on `bus` uses `report` and calls `onProgress`, so it holds both `report` and `this`:

```java
void generate(Report report) {              // report weighs 5 MB
  bus.register(e -> onProgress(report, e)); // bus lives as long as the app
  // no unregister: every call keeps one more report
}
```

With 5 MB reports, 200 calls leave about 1 GB that can't be reclaimed.

## 2. Which references lambdas and inner classes hold

A lambda holds only the variables it uses, plus `this` if it touches an instance field or method. A non-static inner class silently holds `Outer.this`. Since JDK 18, `javac` drops that reference if the class never uses the outer instance. A static nested class doesn't hold the outer object, which makes it a good fit for long-lived listeners and tasks.

## 3. Finding the retained object with a heap dump

1. Watch how much heap is left after each GC. If that level climbs for hours, suspect a leak.
2. Take a dump: `jcmd <pid> GC.heap_dump /tmp/heap.hprof`.
3. Open it in Eclipse MAT, look for classes with unusual instance counts (`$$Lambda`, `Outer$1`) and follow the path to GC roots.

In this example the path leads to `bus`. Keep the lambda in a variable and `unregister` that same variable in `finally`. If the dump points to a cache instead, give it a limit such as Caffeine's `maximumSize`.

## Follow-up questions

- **Is one heap dump enough?** Take two, a few hours apart; comparing them shows which class is growing.
- **Can you use `WeakReference` for listeners?** It helps, but you should still unregister explicitly.
- **Trap:** Don't assume the GC makes leaks impossible in Java. It only frees objects nobody references, so one forgotten listener can still end in OOM.
