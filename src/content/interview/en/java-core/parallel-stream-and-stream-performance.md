---
title: "Are streams slower than for loops? When would you use parallel streams in a backend?"
level: senior
access: max
order: 1030
subtopic: performance-upgrades
tier: extended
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
  wrong:
    - "There is no per-request pool; by default every parallel stream in the JVM shares `ForkJoinPool.commonPool()`."
    - "Parallel streams run on the platform threads of `commonPool()`, not virtual threads, so I/O still holds a thread."
    - "Streams do not forbid I/O; the code runs, just slowly, and it slows everything else sharing the pool."
---

## Short answer

Streams can be **slightly slower than a `for` loop**, but backends are usually slow because of **database and network calls**: **measure before optimising**. `parallelStream()` is almost never used in a web server.

```mermaid
flowchart TD
  Q["Want to run in parallel?"] -->|"inside a request handler"| N["No: shared commonPool"]
  Q -->|"I/O, blocking work"| E["Dedicated executor<br/>or virtual threads"]
  Q -->|"CPU-bound batch, large N"| P["Consider parallel<br/>measure with JMH"]
```

**3 points to say:**

1. Parallel streams share one pool across the whole JVM.
2. An HTTP call inside it makes every other request wait.
3. It only pays off for heavy computation on large data.

## 1. Why is a parallel stream dangerous in a web server?

Like a whole building sharing one lift: if one person holds the door to move furniture, every other floor waits.

- The shared pool has only about (cores - 1) threads.
- One request making slow HTTP calls inside it takes the whole pool.
- The server already runs many requests in parallel; more parallelism only adds switching.

## 2. When does a parallel stream help?

| Factor | Good | Poor |
|---|---|---|
| Kind of work | heavy computation | DB, HTTP calls |
| Source | `ArrayList`, arrays | `LinkedList`, files |
| Where | batch job | request handling |

For parallel I/O, use a dedicated bounded executor or virtual threads (Java 21).

## 3. When are streams really slow?

- `Stream<Integer>` instead of `IntStream`: boxing costs; use `mapToInt`, `sum()`.
- Only switch to `for` in code a profiler has shown to be slow.

## Follow-up questions

- **How do you measure properly?** Use JMH; hand-written timing loops are usually wrong because the JVM hasn't "warmed up".
- **A team rule?** Streams for readable business code, `for` for measured hot spots.
- **Trap:** "`parallelStream()` is always faster on a multi-core machine." With small data or I/O it is often slower and slows other requests.
