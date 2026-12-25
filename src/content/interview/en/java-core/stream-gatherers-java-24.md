---
title: "What are Stream Gatherers (Java 24), and when do you use them instead of collect or a for loop?"
level: mid
access: pro
order: 770
subtopic: lambda-streams
tier: extended
tags: [stream, gatherers, java-24, java-25, virtual-thread]
posts: [nang-java-21-len-25, lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, java-stream-collectors-tomap-reduce, java-25-lts-whats-new]
quiz:
  question: "What does `Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowFixed(2)).toList()` return?"
  options:
    - "`[[1, 2], [2, 3], [3, 4], [4, 5]]`"
    - "`[[1, 2], [3, 4]]`, dropping 5"
    - "`[[1, 2], [3, 4], [5]]`"
    - "It throws because 5 elements don't split evenly into 2"
  answer: 2
  why: "`windowFixed(2)` cuts the stream into groups of 2, and the last group keeps whatever is left. Overlapping windows `[[1, 2], [2, 3], …]` come from `windowSliding(2)`."
  wrong:
    - "Overlapping windows like these come from `windowSliding(2)`; `windowFixed` cuts disjoint groups."
    - "Leftover elements are not dropped: the last window is still emitted, just shorter."
    - "The count does not need to divide evenly; the last window simply holds what is left."
---

## Short answer

A **gatherer** is a **custom intermediate operation** for streams, called with `.gather(...)`: batches, windows, parallel calls. Final since **Java 24** (JEP 485).

| Built-in gatherer | What it does |
| --- | --- |
| `windowFixed(n)` | batches of n elements |
| `windowSliding(n)` | sliding windows of n elements |
| `scan(init, f)` | running total, emits every step |
| `fold(init, f)` | folds into one result |
| `mapConcurrent(n, f)` | calls `f` with at most n in parallel, keeps order |

**3 points to say:**

1. Intermediate; `collect` is the terminal step.
2. Keeps state across elements.
3. `mapConcurrent` runs on virtual threads.

## 1. How do you use them?

Like a packing machine on a conveyor belt: every 500 items, it seals a box.

```java
events.stream().gather(Gatherers.windowFixed(500)).forEach(repo::saveAll);

Stream.of(1, 2, 3).gather(Gatherers.scan(() -> 0, Integer::sum)).toList();  // [1, 3, 6]

ids.stream().gather(Gatherers.mapConcurrent(10, client::price)).toList();   // at most 10 calls at once
```

## 2. When not to use them?

- Building a `Map` or `List`: `collect` is still the right place.
- Long, branchy logic: a `for` loop reads better than a custom gatherer.
- Parallel I/O that must cancel on failure and time out: use `StructuredTaskScope`.

## Follow-up questions

- **How do you write your own?** `Gatherer.ofSequential(initializer, integrator, finisher)`; the integrator returns `false` to stop early.
- **Does `mapConcurrent` keep order?** Yes, results follow input order even if calls finish out of order.
- **Trap:** "`mapConcurrent` is the same as `parallel()`." `parallel()` splits CPU work over the ForkJoinPool; `mapConcurrent` is for I/O waits.
