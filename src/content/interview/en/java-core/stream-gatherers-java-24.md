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

A gatherer is a custom intermediate operation for streams, called with `.gather(...)`. Final since Java 24 (JEP 485).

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

## 1. Writing 1,200 events to the DB in batches of 500

`map` sees one element at a time, so it can't build batches. Before Java 24 you kept a list in a `for` loop, saved it at 500, and had to remember the leftovers. `windowFixed(500)` does exactly that: 1,200 events become batches of 500, 500 and 200. The last one is shorter, but it isn't dropped.

```java
events.stream().gather(Gatherers.windowFixed(500)).forEach(repo::saveAll);

Stream.of(1, 2, 3).gather(Gatherers.scan(() -> 0, Integer::sum)).toList();  // [1, 3, 6]
```

For overlapping windows, such as a three-day moving average, use `windowSliding(3)`.

## 2. `mapConcurrent(10, ...)` caps calls at 10 at once

```java
ids.stream().gather(Gatherers.mapConcurrent(10, client::price)).toList();
```

Each call runs on its own virtual thread. Once 10 are in flight, the next element waits, so the price service isn't flooded.

## 3. When to stay with `collect`, `for` or `StructuredTaskScope`

To build a `Map` or `List`, `collect` is enough. Long logic with many branches is easier to read as a `for` loop than as a custom gatherer. I/O that needs one shared timeout, or where one failure must cancel the rest at once, fits `StructuredTaskScope` (still a preview in Java 25).

## Follow-up questions

- **How do you write your own?** `Gatherer.ofSequential(initializer, integrator, finisher)`; the integrator returns `false` to stop early.
- **Does `mapConcurrent` keep order?** Yes, results follow input order even when later calls finish first.
- **Trap:** Using `parallel()` for HTTP calls because it looks like `mapConcurrent`. `parallel()` runs on the shared ForkJoinPool, so its few threads end up held while they wait on the network.
