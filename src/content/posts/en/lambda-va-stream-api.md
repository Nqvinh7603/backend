---
title: "Lambdas and the Stream API: functional interfaces, lazy pipelines, Collectors and the traps"
description: "When streams make code easier to read and when they make it harder: lazy pipelines that run one element at a time, why side effects and parallel lose data, toMap duplicate keys, Optional, the cost of boxing measured with a benchmark, Stream Gatherers (JDK 24) and how to review stream code an AI wrote. Code runs on JDK 21 and JDK 25."
date: 2026-11-18
area: java-core
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [stream-api, lambda, functional-interface, collectors, optional, parallel-stream]
---

:::summary
```mermaid
flowchart LR
  S["Source"] --> M["Intermediate: lazy"]
  M --> T["Terminal: pulls one element at a time"]
  T --> R["Result"]
  M -.->|"side effect + parallel"| X["Lost data"]
```

- A stream describes **the result you want**; the library decides when, in what order and on which thread it runs.
- Nothing runs without a terminal operation; `findFirst` and `limit` stop early.
- Lambdas in a stream must be **pure functions**: writing to an outside variable plus `parallel()` loses data.
- `toMap` throws `IllegalStateException` on duplicate keys; `Stream.toList()` returns an unmodifiable list.
- Early exits on several conditions, running totals, checked exceptions: use a `for` loop.

**Read on if:** you're about to review an AI-written "for loop to stream" refactor.
:::

::::sheet
### Functional interfaces
An interface with exactly **one** abstract method. Lambdas and method references (`String::length`) are just short ways to write an instance of it.

| Interface | Signature | Used for |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | `map` |
| `Predicate<T>` | `boolean test(T)` | `filter` |
| `Consumer<T>` | `void accept(T)` | `forEach` |
| `Supplier<T>` | `T get()` | `orElseGet`, factories |

### The lazy pipeline
Intermediate operations only **describe** work; the terminal operation pulls data through. Elements travel **one at a time** through the whole chain, so `findFirst` can stop early.

```mermaid
flowchart TD
  S["Source: a, bb, ccc, dddd"] --> F["filter: a dropped, bb passes"]
  F --> M["map: BB"]
  M --> T["findFirst: stops at once"]
  T -.-> X["ccc, dddd are never read"]
```

### Collectors you'll use
`groupingBy` splits by key and takes a downstream collector per group. `toMap` throws `IllegalStateException` on a **duplicate key**, so pass a merge function.

```java
// revenue per customer, sorted map
orders.stream().collect(groupingBy(
    Order::customer, TreeMap::new,
    summingLong(Order::amount)));
// duplicate key: keep the largest order
orders.stream().collect(toMap(
    Order::customer, Order::amount, Math::max));
```

### Using Optional properly
`Optional` is a **return type** for "there may be no result". Don't use it for fields, parameters or collection elements.

- `orElse(x)` always evaluates `x`; `orElseGet` only when empty
- Missing is a business error: `orElseThrow(...)`
- `isPresent()` + `get()` is just a longer null check
- An empty collection beats `Optional<List<T>>`

### The cost of boxing
A `Stream<Integer>` holds objects, and each step may allocate new ones. `IntStream` and `LongStream` work on primitives directly. Rough run over 10 million numbers, JDK 21:

| Style | Median |
| --- | --- |
| `for` loop over `int[]` | ~21 ms |
| `IntStream` | ~30 ms |
| `Stream<Long>` + `reduce` | ~73 ms |
| Parallel `IntStream`, 10 cores | ~6 ms |

### Parallel streams
`parallel()` runs on `ForkJoinPool.commonPool()`, shared by the whole JVM. It pays off only with big data, CPU-heavy work, **no side effects** and no I/O.

```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel()
    .forEach(unsafe::add); // size = 21630
List<Integer> safe = IntStream.range(0, 100_000)
    .parallel().boxed().toList(); // 100000
```

### Remember
- No terminal operation, nothing runs.
- `Stream.toList()` returns an unmodifiable list.
- `sorted` on an infinite stream hangs; put `limit` first.
- A stream can be consumed only once.
### Interview points
- `map` vs `flatMap`? → `flatMap` turns each element into a stream, then flattens.
- Are streams slower than `for`? → Slightly in hot loops; boxing is the big gap.
- When not to go parallel? → In request handlers, with I/O, with poorly splitting sources.
### Common mistakes
- Business logic in `peek`: `count()` may skip the whole pipeline.
- Catching checked exceptions in a lambda and returning `null`, hiding the error.
- `toMap` without a merge function: tests pass, production fails on duplicates.
::::

## 1. The problem

AI turns a revenue `for` loop into a stream and adds `.parallel()` "to make it faster". Tests with 50 orders pass. In production with 100,000 orders the total is off by about 10% every run. A week later `toMap` throws because one customer has two orders.

## 2. Key idea

A `for` loop is a command: "do this step, then that one". A **stream** is a **description** of the result. Intermediate steps (`filter`, `map`) are **lazy**: only when a terminal operation (`collect`, `findFirst`) is called does data flow through, one element at a time. Lambda code that assumes an order or a moment of execution is wrong.

| Assumption from `for` loops | In a stream |
| --- | --- |
| Every line in the body runs | `peek` may not run (`count()` can skip the pipeline) |
| Runs on one thread | `parallel()` splits work onto `ForkJoinPool.commonPool()`, shared by the whole JVM |
| Throw anything | `Function.apply` declares no `throws`: checked exceptions must be wrapped |
| Duplicate keys overwrite | `toMap` throws on duplicates |

### 2.1 What to use when?

| Tool | Use when | Don't use when |
| --- | --- | --- |
| **Stream** | filtering, transforming, grouping, counting | early exits on several conditions, stateful running totals |
| **`for` loop** | complex `break`, mutating several variables, checked exceptions | it's just `filter` + `map` + `toList` |
| **`parallel()`** | millions of elements, CPU-heavy, batch jobs | inside request handlers, with I/O |
| **`toMap`** | keys are certainly unique, or you pass a merge function | keys are "usually" unique: use `groupingBy` |
| **`Optional`** | return type for "might be absent" | fields, parameters, DTOs |

The test: a reviewer understands it in seconds. Past 4–5 steps, extract a named method.

### 2.2 Are streams slow?

The big cost is **boxing** (`Stream<Integer>` holds objects), not streams. A rough run over 10 million numbers: `IntStream` ~30 ms, `Stream<Long>` + `reduce` ~73 ms. For large data use `mapToLong`, `IntStream`. A few hundred elements with I/O: don't bother.

## 3. In Java

```java
record Order(String id, String customer, String status, long amount) {}

// PAID revenue per customer, ordered map
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}

// Keys may repeat: always say how to merge
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max));
// {an=200, binh=300, chi=50}

List<String> bigIds = orders.stream().filter(o -> o.amount() >= 100).map(Order::id).toList();
// [o1, o3, o5]; bigIds.add(...) throws UnsupportedOperationException

String name = findById(id).map(Order::customer).orElse("none");  // orElse always evaluates its argument
```

Other languages: C# LINQ and Kotlin `Sequence` are lazy too; Node.js has `Object.groupBy`. JDK 24+ has **Stream Gatherers** (`Gatherers.windowFixed`, `scan`, `mapConcurrent`) for custom intermediate operations.

::::deep[Common traps: peek, reused streams, checked exceptions, orElse]
- **Reusing a stream** throws `IllegalStateException`. Return a collection; don't store a `Stream` in a field.
- **`peek`**: `List.of(1, 2, 3).stream().peek(System.out::println).count()` prints nothing. Don't put business logic in `peek`.
- **Checked exceptions**: `map(Files::readString)` doesn't compile. Don't `catch` and `return null`; wrap in `UncheckedIOException` keeping the cause.
- **`orElse(x)`** always evaluates `x`, even when a value is present; if `x` is expensive (a DB query) use `orElseGet(() -> x)`.
- **Order**: `groupingBy` returns a `HashMap` by default; pass `TreeMap::new` when order matters.
- **`sorted` on an infinite stream** hangs; put `limit` first.
::::

## 4. Working with AI

**Delegate to AI:** turning simple `for` loops into `filter`/`map`/`collect`, generating test data with duplicate keys and `null`s.

**Check yourself:**

- [ ] No lambda writes to an outside list, map or variable.
- [ ] Every `toMap` has a merge function, or a reason why keys are unique.
- [ ] No `catch` returning `null` in lambdas; no business logic in `peek`.
- [ ] `parallel()` isn't in a request handler and doesn't wrap I/O.
- [ ] If old code mutated the returned list, it wasn't switched to `toList()`.

## 5. Exercises

### Exercise 1: Review a "same behaviour" refactor

AI wrote this, describing it as "same behaviour, faster thanks to parallel". Find the bug, name a test, fix it.

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

::::deep[Solution to Exercise 1]
The lambda writes to a `HashMap` from several `commonPool` threads; `HashMap` isn't thread-safe, so updates are lost. With 100,000 orders of 1 each, five runs gave 90038, 90914, 89912, 86979 and one `ConcurrentModificationException`.

Test: compare the total with a sequential `for` loop over 100,000 orders, repeated 10 times since the bug doesn't show every run.

Fix: `orders.stream().filter(...).collect(groupingBy(Order::customer, summingLong(Order::amount)))`. `groupingBy` is correct even in parallel, but only turn on `parallel()` after measuring a gain.
::::

### Exercise 2: Read the incident

At 14:00, p99 of every API goes from 80 ms to 2.5 s, CPU at 20%. The `/reprice` endpoint is receiving a batch of 5,000 SKUs. Thread dump: 9 `ForkJoinPool.commonPool-worker-*` threads sit in `SocketInputStream.read`, going through `skus.parallelStream().map(pricingClient::fetch)`. Diagnose, act within 15 minutes, fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** `commonPool` is shared by the whole JVM with only cores − 1 threads. `/reprice` holds all 9 waiting on HTTP, so every other `parallelStream` queues. CPU is low because threads are waiting on the network.
- **15 minutes:** block or rate-limit `/reprice`, or deploy a build without `.parallel()`.
- **Root fix:** I/O doesn't belong in `commonPool`. Use a dedicated executor, or virtual threads with a `Semaphore`; JDK 24+ has `Gatherers.mapConcurrent(16, pricingClient::fetch)`. Add HTTP client timeouts.
::::

## Summary

- Intermediate steps are lazy; nothing runs without a terminal operation.
- Stream lambdas are pure; results leave through `collect`.
- `toMap` needs a merge function when keys can repeat.
- `parallel()` uses the shared `commonPool`: not for I/O or request handlers.
- With running state or checked exceptions, a `for` loop reads better.

Further reading: [Nested classes and lambdas](/en/posts/nested-class-va-lambda).

## Useful phrases for interviews

- "Intermediate operations are lazy; nothing runs until a terminal operation pulls the data through."
- "`findFirst` short-circuits, so the rest of the source is never read."
- "`sorted` is a stateful operation, so it has to consume the whole source first."
- "I pass `summingLong` as the downstream collector to `groupingBy`."
- "Without a merge function, `toMap` throws on the first duplicate key."
- "`Stream.toList()` is unmodifiable, so a blind replace of `Collectors.toList()` can break callers at runtime."
- "In my rough benchmark, boxing was the main cost, not the stream itself."
- "Parallel streams share the common pool, so I keep them off the request path."
- "Lambdas in a stream should be free of side effects; let the collector do the combining."
- "The reduce operator must be associative, or the parallel result is wrong."
- "For concurrent I/O on JDK 24 and later, I'd use `Gatherers.mapConcurrent` rather than a parallel stream."

---

Self-compiled notes from official documentation and hands-on practice.
