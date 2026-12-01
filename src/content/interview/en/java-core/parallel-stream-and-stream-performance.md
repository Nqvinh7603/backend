---
title: "Are streams slower than for loops? When would you use parallel streams in a backend?"
level: senior
access: pro
order: 1020
subtopic: performance-upgrades
tags: [stream, performance, parallel]
posts: [lambda-va-stream-api]
related: [java-stream-collectors-tomap-reduce, java-stream-pipeline-lazy-map-flatmap]
quiz:
  question: "In a web server, an endpoint uses `parallelStream()` to make an HTTP call to another service per element. What is the problem?"
  options:
    - "None: each request gets its own pool for parallel streams"
    - "Parallel streams run on virtual threads, so nothing blocks"
    - "Blocking calls tie up the JVM-wide shared `commonPool()`"
    - "A runtime error, because streams do not allow I/O calls"
  answer: 2
  why: "Parallel streams run on the JVM-wide `commonPool()` with about cores - 1 threads; blocking I/O there stalls everything else that uses the pool. For parallel I/O use a bounded executor or virtual threads."
---

## Short answer

In a hot loop a stream **can be tens of percent slower than `for`**, but a backend spends its time on **I/O**: **measure before banning**. A parallel stream runs on **`ForkJoinPool.commonPool()`, shared by the whole JVM**, so it is almost never used in a web server.

```mermaid
flowchart TD
  Q["Want to run in parallel?"] -->|"inside a request handler"| N["No: shared commonPool"]
  Q -->|"I/O, blocking work"| E["Dedicated executor<br/>or virtual threads"]
  Q -->|"CPU-bound batch, large N"| P["Consider parallel<br/>measure with JMH"]
```

**3 points to say:**

1. Streams are **slightly slower than `for`** on hot paths (boxing, pipeline overhead), but the usual bottleneck is **I/O**: **measure with JMH/a profiler** before optimizing.
2. Parallel streams use **`ForkJoinPool.commonPool()`** (cores - 1 threads), shared by the whole JVM; blocking I/O there makes **every other request wait**.
3. Worth it only for **CPU-bound batches, large data, well-splitting sources** (`ArrayList`, arrays); for parallel I/O use a **bounded dedicated executor or virtual threads**.

## 1. When are streams really slower?

- **Boxing**: `Stream<Integer>` instead of `IntStream`; use `mapToInt`, `sum()`.
- **Short pipelines over a few elements** in a hot loop called millions of times.
- **Hand-written benchmarks** without warm-up usually give wrong results; the JIT can often inline lambdas.

## 2. Why are parallel streams dangerous in a web server?

- **Shared pool**: the common pool has (cores - 1) threads, shared with default `CompletableFuture`s and every request. One request doing blocking I/O inside a parallel stream takes the whole pool, and other requests wait.
- **Already parallel**: Tomcat's thread pool already runs many requests at once; extra parallelism inside only adds context switches.
- **Split/merge overhead**: exceeds the benefit when N is small (rough rule: N × cost per element > ~10,000 operations before it pays off).

## 3. When do parallel streams help?

| Factor | Good | Poor |
|---|---|---|
| Kind of work | CPU-bound | I/O, blocking |
| Data source | `ArrayList`, arrays, `IntStream.range` | `LinkedList`, `Stream.iterate`, I/O |
| Operations | order-free, no side effects | `findFirst`, `limit`, `forEachOrdered`, side-effecting collectors |
| Where | batch jobs | request handlers |

For parallel I/O use **a dedicated bounded executor** or **virtual threads** (Java 21).

## 4. What convention should the team follow?

"**Streams for readable business code, `for` for hot paths the profiler has identified**", instead of a ban. Evidence: JMH, `-XX:+PrintCompilation`, async-profiler.

## Follow-up questions

- **Can you run a parallel stream in your own ForkJoinPool?** Yes, with `pool.submit(() -> list.parallelStream()...)`, but that relies on an implementation detail; prefer an explicit executor.
- **How do you avoid boxing?** `mapToInt`, `IntStream`, `sum()` instead of `reduce(0, Integer::sum)` on a `Stream<Integer>`.
- **Trap:** "`parallelStream()` is always faster on a multi-core machine." With small data or I/O it is often slower and hurts other requests.
