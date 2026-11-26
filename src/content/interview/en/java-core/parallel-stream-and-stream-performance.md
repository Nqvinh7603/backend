---
title: "Are streams slower than for loops? When would you use parallel streams in a backend?"
level: senior
access: pro
order: 1140
tags: [stream, performance, parallel]
posts: [lambda-va-stream-api]
related: [java-stream-collectors-tomap-reduce, java-stream-pipeline-lazy-map-flatmap]
---

## Short answer

In hot loops over primitive data, streams can be tens of percent slower than a `for` loop because of lambdas, boxing and pipeline overhead, but in backend services time is usually spent on I/O (DB, HTTP), so the difference rarely matters. Banning streams for performance is optimising the wrong thing: measure with JMH or a profiler first. Parallel streams run on the JVM-wide shared `ForkJoinPool.commonPool()`, so I almost never use them in a web server; I'd only consider them for CPU-bound work on large, well-splitting data in batch jobs.

## Deep dive

### When streams really are slower
- Boxing: `Stream<Integer>` instead of `IntStream`; use `mapToInt`, `sum()`.
- Very short pipelines over a few elements inside a hot loop called millions of times.
- The JIT usually inlines lambdas; hand-written benchmarks without warm-up are usually wrong.

### Why parallel streams are risky in a backend
- The common pool has cores - 1 threads, shared with default `CompletableFuture` async calls and every request. One request running a parallel stream with blocking I/O can starve the pool and stall others.
- Requests are already parallelised by Tomcat's thread pool; adding parallelism inside only adds context switches.
- Splitting and merging costs more than it saves for small N (rough rule: N × cost per element > ~10,000 operations).
- Poorly splitting sources: `LinkedList`, `Stream.iterate`, I/O. Good ones: `ArrayList`, arrays, `IntStream.range`.
- Order-dependent operations (`findFirst`, `limit`, `forEachOrdered`) and side-effecting collectors erase the gain or introduce races.

If you need parallel I/O, use a dedicated bounded executor, or virtual threads (Java 21), not parallel streams.

## Tips & follow-ups

- What to tell the team: adopt a convention, "streams for readable business code, `for` loops for hot paths the profiler identified", instead of a ban.
- Follow-up: "Can you run a parallel stream in a custom ForkJoinPool?" → yes via `pool.submit(() -> list.parallelStream()...)`, but it relies on an implementation detail; prefer an explicit executor.
- Bonus points: cite JMH, `-XX:+PrintCompilation` or async-profiler as evidence.
- **Common misconception:** `parallelStream()` is always faster on a multi-core machine. With small data or I/O it is often slower and hurts other requests.
