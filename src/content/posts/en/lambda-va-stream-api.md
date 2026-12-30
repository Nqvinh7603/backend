---
title: "Lambdas and the Stream API: functional interfaces, lazy pipelines, Collectors and the traps"
description: "A revenue loop is rewritten as a stream, with parallel added for speed, and the total comes out about 10% short in production. From there: how a stream really runs, why lambdas shouldn't write to the outside, when toMap breaks, and when a for loop is still easier to read."
date: 2026-11-18
area: java-core
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [stream-api, lambda, functional-interface, collectors, optional, parallel-stream]
---

:::summary
A stream only describes what you want; data starts moving, one element at a time, when something asks for the result. The lambdas inside should take a value and return a value, without writing to variables outside. `parallel()` borrows one pool shared by the whole JVM, so it doesn't belong in request handlers or around network calls.
:::

::::sheet
### A functional interface has one abstract method
Lambdas and method references such as `String::length` are short ways to write an instance of a **functional interface**.

| Interface | Signature | Used for |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | `map` |
| `Predicate<T>` | `boolean test(T)` | `filter` |
| `Consumer<T>` | `void accept(T)` | `forEach` |
| `Supplier<T>` | `T get()` | `orElseGet`, factories |

### Lazy streams and stopping early with findFirst
Intermediate operations only record the work, and the stream runs when it reaches a **terminal operation**. Each element goes through the whole chain before the next one, so `findFirst` can stop early.

```mermaid
flowchart TD
  S["Source: a, bb, ccc, dddd"] --> F["filter: a dropped, bb passes"]
  F --> M["map: BB"]
  M --> T["findFirst: stops at once"]
  T -.-> X["ccc, dddd are never read"]
```

### The groupingBy and toMap collectors
`groupingBy` splits elements by key and takes another collector to combine each group. `toMap` throws `IllegalStateException` on a duplicate key, so pass a **merge function**.

```java
// revenue per customer, sorted map
orders.stream().collect(groupingBy(
    Order::customer, TreeMap::new,
    summingLong(Order::amount)));
// duplicate key: keep the largest order
orders.stream().collect(toMap(
    Order::customer, Order::amount, Math::max));
```

### Use Optional only as a return type
A method returns `Optional` when there may be no result. Don't use it for fields, parameters or collection elements.

- `orElse(x)` always evaluates `x`, while `orElseGet` does so only when empty
- Use `orElseThrow(...)` when a missing result is a business error
- `isPresent()` then `get()` is just a longer null check
- Return an empty collection instead of `Optional<List<T>>`

### Boxing slows down numeric streams
A `Stream<Integer>` holds objects, so each step may allocate new ones, while `IntStream` works on primitives directly. This is a rough measurement of 10 million numbers on JDK 21.

| Style | Median |
| --- | --- |
| `for` loop over `int[]` | ~21 ms |
| `IntStream` | ~30 ms |
| `Stream<Long>` + `reduce` | ~73 ms |
| Parallel `IntStream`, 10 cores | ~6 ms |

### Parallel streams share the commonPool
`parallel()` runs on `ForkJoinPool.commonPool()`, shared by the whole JVM. It only helps with large data and CPU-heavy work, without I/O or **side effects**.

```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel()
    .forEach(unsafe::add); // size = 21630
List<Integer> safe = IntStream.range(0, 100_000)
    .parallel().boxed().toList(); // 100000
```

### Remember
- Without a terminal operation, the stream doesn't run.
- `Stream.toList()` returns an unmodifiable list.
- An infinite stream needs `limit` before `sorted`.
- A stream can be consumed only once.
### Interview points
- How does `map` differ from `flatMap`? → `flatMap` turns each element into a stream, then flattens.
- Are streams slower than `for`? → Slightly; boxing causes the big difference.
- When should you avoid parallel? → In request handlers, with I/O, or when the source splits badly.
### Common mistakes
- Putting business logic in `peek`, when `count()` may skip the whole pipeline.
- Catching a checked exception in a lambda and returning `null`, which hides the error.
- Using `toMap` without a merge function, which fails in production on duplicate keys.
::::

The method that adds up revenue per customer is a `for` loop that has been right all year. Someone asks an AI to tidy it up:

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

The test with 50 orders passes. Production has 100,000 orders, and the total is about 10% short, by a different amount on every run and with no exception.

## Use groupingBy instead of forEach writing to a HashMap

**Declare the result you want and let `collect` build it. Don't let a lambda write to a variable outside.**

The broken version has several threads writing to one `HashMap`, which isn't safe for that. Some additions overwrite each other and are lost.

```java
record Order(String id, String customer, String status, long amount) {}

// PAID revenue per customer, ordered map
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}
```

- Each lambda takes an order and returns a value, and the same order always gives the same result. That is called a pure function.
- `o -> o.status()...` and `Order::customer` are two short ways to write an object with exactly one method: `filter` wants a `Predicate`, `groupingBy` wants a `Function`.
- `TreeMap::new` keeps the map in order. Without it you get a `HashMap`, whose printing order you can't predict.

## Streams are lazy and run only at a terminal operation

**`filter` and `map` only record what to do. Data is processed when the stream reaches a terminal operation such as `collect` or `findFirst`.**

Each order goes through the whole chain before the next one starts, so `findFirst` stops at the first match without reading all 100,000 orders.

Don't guess whether a lambda will run. `List.of(1, 2, 3).stream().peek(System.out::println).count()` prints nothing, because Java already knows the list has 3 elements and skips the chain. Use `peek` only to print values while debugging, never to send an email.

## toMap throws Duplicate key when keys repeat

**`toMap` with two arguments throws on a repeated key. Unless you are sure keys are unique, pass a merge function.**

The customer `an` has two orders, and `toMap` throws `Duplicate key an`.

```java
// Keys may repeat: say how to merge
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max));
// {an=200, binh=300, chi=50}
```

| Key | How to write it |
| --- | --- |
| Certain to be unique, such as a primary key | `toMap` with two arguments |
| "It usually doesn't repeat" | Add a merge function, or switch to `groupingBy` |

Another common mistake when moving old code to streams: `toList()` returns a list that can't be modified, so calling `add` on it gives an `UnsupportedOperationException`.

## Parallel streams share ForkJoinPool.commonPool

**`parallel()` uses one pool for the whole JVM, so if one place holds its threads to wait on the network, everything else waits too.**

The pool has as many threads as cores minus one. Turn it on only when all three are true, and never in a request handler:

- There are millions of elements.
- The work is pure computation.
- You have measured that it is faster.

When a stream seems slow, look at the number type first. `Stream<Long>` wraps every number in an object (boxing), so switching to `mapToLong` usually gains more than adding `parallel()`. For a few hundred elements the difference doesn't matter.

| 10 million numbers on JDK 21, rough measurement | Time |
| --- | --- |
| `IntStream` | about 30 ms |
| `Stream<Long>` with `reduce` | about 73 ms |

## Cases where a for loop is better than a stream

**Use a stream to filter, transform, group and count. Use `for` to stop halfway, change several variables or throw checked exceptions.**

`map(Files::readString)` doesn't compile, because `map` won't let an `IOException` out. Don't `catch` it and `return null`, or nobody can tell which file failed. Use `for` with `throws` on the method, or wrap it in an `UncheckedIOException` and keep the original cause.

Once a chain is longer than four or five steps, pull part of it out into a named method.

## Exercises

### Exercise 1: Write a test that shows parallelStream loses data

Take the code from the top of this post. Its author says "same behaviour, faster thanks to parallel", and the 50-order test is green. Write a test that turns it red on every run.

::::deep[Solution to Exercise 1]
Create 100,000 orders worth 1 each and compare the total with a plain `for` loop. One trial gave five results: 90038, 90914, 89912, 86979, and one `ConcurrentModificationException`. Your machine will give different numbers.

This is a race condition: the result depends on how the threads' writes interleave, so some runs won't show it. Repeat it 10 times inside the same test and require every run to be right.

Fix it with `groupingBy` as shown above. `groupingBy` stays correct in parallel, because each thread collects into its own map and the maps are merged afterwards. Whether parallel is worth turning on is something to measure first.
::::

### Exercise 2: HTTP calls in parallelStream slow down other APIs

At 14:00 the p99 of every API goes from 80 ms to 2.5 s, with CPU at only 20%. The `/reprice` endpoint is receiving a batch of 5,000 SKUs. The thread dump shows 9 `ForkJoinPool.commonPool-worker-*` threads blocked in `SocketInputStream.read`, coming from the line `skus.parallelStream().map(pricingClient::fetch)`. Why are the other APIs slow too, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The machine has 10 cores, so the common pool has 9 threads, and `/reprice` is holding all 9 to wait for HTTP. Any other API that uses `parallelStream` has to queue. CPU is low because those threads aren't computing anything; they are all waiting for the network.

In the first 15 minutes, block or limit `/reprice`, or deploy a build without `parallelStream` on that line.

In the long run, waiting on the network needs its own place to run: a separate executor, or virtual threads with a `Semaphore` so that you don't send all 5,000 calls to the pricing service at once. Since JDK 24, `Gatherers.mapConcurrent(16, pricingClient::fetch)` does this inside the stream. Add a timeout to the HTTP client too.
::::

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
