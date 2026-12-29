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

The method that adds up revenue per customer is a ten-line `for` loop that has been right all year. Someone asks an AI to tidy it up and gets this:

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

The test with 50 orders passes. Production has 100,000 orders, and the total is about 10% short, by a different amount on every run. There is no exception to follow.

The code uses a stream but still works the way a `for` loop does: there is a map outside, and each order adds to it. A `for` loop runs on one thread, so that works. `parallelStream` hands the orders to several threads that all write to one `HashMap`. A `HashMap` isn't safe for concurrent writes, so some additions overwrite each other and are lost.

## Use groupingBy instead of forEach writing to a HashMap

The way that suits a stream is to declare the result you want and let `collect` build it:

```java
record Order(String id, String customer, String status, long amount) {}

// PAID revenue per customer, ordered map
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}
```

The lambdas no longer write to anything outside. Each one takes an order and returns a value, and the same order always gives the same result. A function like that is called a pure function. `o -> o.status()...` and `Order::customer` are really two short ways to write an object with exactly one method: `filter` wants a `Predicate`, `groupingBy` wants a `Function`.

The `TreeMap::new` in the middle keeps the map in order. Leave it out and you get a `HashMap`, whose printing order you can't predict.

## Streams are lazy and run only at a terminal operation

`filter` and `map` only record what has to be done. The stream starts processing data when it reaches a terminal operation such as `collect`, `toList` or `findFirst`, and each order goes through the whole chain before the next one starts. That is how `findFirst` can stop at the first match without reading all 100,000 orders.

So don't guess when a lambda will run, or whether it will. The line `List.of(1, 2, 3).stream().peek(System.out::println).count()` prints no numbers, because Java already knows the list has 3 elements and skips the chain. Use `peek` only to print values while debugging. If you send an email inside `peek`, there will be times when it isn't sent.

## toMap throws Duplicate key when keys repeat

A week later another piece of code fails: `toMap` throws `Duplicate key an`, because the customer `an` has two orders. When it was written, everybody assumed one order per customer. On a repeated key, `map.put` silently overwrites, while `toMap` throws so that you decide how to merge.

```java
// Keys may repeat: say how to merge
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max));
// {an=200, binh=300, chi=50}
```

When I read a `toMap` with two arguments, I ask right away why the key can't repeat. A primary key is a fine answer. If the answer is "it usually doesn't", add a merge function or switch to `groupingBy`.

There is one more common mistake when moving old code to streams: `toList()` returns a list that can't be modified. If something further down calls `add` on it, you get an `UnsupportedOperationException`.

## Parallel streams share ForkJoinPool.commonPool

`parallel()` pushes work into `ForkJoinPool.commonPool()`, one pool for the whole JVM with as many threads as cores minus one. If one request holds those threads to wait on the network, everything else that needs the pool has to wait as well.

I only turn it on when three things are true: there are millions of elements, the work is pure computation, and I have measured that it is faster. A nightly job sometimes qualifies. In a request handler I leave it off.

When a stream seems slow, look at the number type first. In a rough measurement of 10 million numbers on JDK 21, `IntStream` took about 30 ms and `Stream<Long>` with `reduce` about 73 ms, because every number is wrapped in an object (boxing). Switching to `mapToLong` usually gains more than adding `parallel()`. For a few hundred elements, the difference doesn't matter.

## Cases where a for loop is better than a stream

For filtering, transforming, grouping and counting, a stream reads faster. I go back to `for` when I have to stop halfway on several conditions, when I'm keeping a running total and changing several variables at once, or when the code inside throws a checked exception.

That last case is often fixed badly. `map(Files::readString)` doesn't compile, because `map` won't let an `IOException` out, so people `catch` it and `return null`, and nobody can tell which file failed or why. A `for` loop with `throws` on the method is clearer. If it has to stay in the stream, wrap it in an `UncheckedIOException` and keep the original cause.

Once a chain is longer than four or five steps, pull part of it out into a named method, so the next reader can follow each step quickly.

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
