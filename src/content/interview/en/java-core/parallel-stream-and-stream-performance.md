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

Streams can be slightly slower than a `for` loop, but backends are usually slow because of the database and the network. Measure before optimising, and keep `parallelStream()` out of request handlers.

```mermaid
flowchart TD
  Q["Want to run in parallel?"] -->|"inside a request handler"| N["No: shared commonPool"]
  Q -->|"I/O, blocking work"| E["Dedicated executor<br/>or virtual threads"]
  Q -->|"CPU-bound batch, large N"| P["Consider parallel<br/>measure with JMH"]
```

**3 points to say:**

1. Parallel streams share one pool across the whole JVM.
2. An HTTP call inside one makes other code wait.
3. Only worth it for heavy computation on large data.

## 1. HTTP calls in `parallelStream()` tie up `commonPool()`

Take 40 product prices to fetch, 200 ms per HTTP call, on an 8-core machine. `parallelStream()` runs on `ForkJoinPool.commonPool()`, which defaults to 7 threads; with the request's own thread that makes 8. Forty calls over 8 threads take 1 second at best.

All that time the pool's 7 threads only wait on the network. The whole JVM shares this pool, so parallel streams in other requests, or `CompletableFuture.supplyAsync` without an executor, slow down too.

## 2. Parallel I/O on a dedicated executor or virtual threads

With a bounded executor of its own, a slow remote service fills only that pool. Since Java 21 you can use virtual threads instead, plus a `Semaphore` so you don't flood the other service with calls.

## 3. Parallel streams suit CPU-heavy batch jobs

Consider one when the job runs on its own, the work is pure CPU and the data is large. An `ArrayList` or array splits in half easily by index; a `LinkedList` or a file read line by line splits poorly. In a request handler there is almost nothing to gain, since the cores are already busy with other requests.

## 4. Boxing in `Stream<Integer>`

Summing through a `Stream<Integer>` wraps and unwraps every `Integer`. `mapToInt(...).sum()` removes that cost. Rewrite it as a `for` loop only when a profiler points at that exact code.

## Follow-up questions

- **How do you measure properly?** Use JMH. Hand-written timing loops mislead because the JIT hasn't finished compiling.
- **A team rule?** Streams for readable business code, `for` for hot spots you have measured.
- **Trap:** Adding `parallel()` because the machine has many cores. A few dozen elements with light work usually get slower, since splitting and merging cost more than the work itself.
