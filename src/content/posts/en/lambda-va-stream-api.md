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

The method that adds up revenue per customer is a ten-line `for` loop that has been right all year. Someone asks an AI to tidy it up and gets this:

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

The test with 50 orders passes. Production has 100,000 orders, and the total is about 10% short, by a different amount on every run. There is no exception to follow.

The code looks like a stream but still thinks like a `for` loop: there is a map outside, and each order adds to it. A `for` loop runs on one thread, so that works. `parallelStream` hands the orders to several threads, all writing to a `HashMap` that was never built for it, and additions that land on top of each other are lost.

## Let the stream collect the result

The way that suits a stream is to say what result you want and let it do the collecting:

```java
record Order(String id, String customer, String status, long amount) {}

// PAID revenue per customer, ordered map
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}
```

There is no variable outside any more. Each lambda takes an order and returns a value, and gives the same answer no matter who calls it or when. That is called a pure function. `o -> o.status()...` and `Order::customer` are really two short ways to write an object with exactly one method: `filter` wants a `Predicate`, `groupingBy` wants a `Function`.

The `TreeMap::new` in the middle keeps the map in order. Leave it out and you get a `HashMap`, whose printing order you can't predict.

## Nothing runs until someone asks

`filter` and `map` only write down what has to be done. It takes a terminal operation such as `collect`, `toList` or `findFirst` to get the data moving, and each order goes through the whole chain before the next one starts. That is how `findFirst` can stop at the first match without reading all 100,000 orders.

So don't guess when a lambda will run, or whether it will. The line `List.of(1, 2, 3).stream().peek(System.out::println).count()` prints no numbers, because Java already knows the list has 3 elements and skips the chain. Use `peek` only for looking around while debugging. Put an email in there and one day it won't be sent.

## A customer with two orders

A week later another piece breaks: `toMap` throws `Duplicate key an`. When it was written, everybody assumed one order per customer. On a repeated key, `map.put` silently overwrites, while `toMap` refuses to guess for you.

```java
// Keys may repeat: say how to merge
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max));
// {an=200, binh=300, chi=50}
```

When I read a `toMap` with two arguments, I ask right away why the key can't repeat. A primary key is a fine answer. If the answer is "it usually doesn't", add a merge function or switch to `groupingBy`.

There is one more place where people trip when moving old code to streams: `toList()` returns a list that can't be modified. If something further down calls `add` on it, you get an `UnsupportedOperationException`.

## parallel runs on a borrowed pool

`parallel()` pushes work into `ForkJoinPool.commonPool()`, one pool for the whole JVM with as many threads as cores minus one. If one request uses it to wait on the network, everything else that uses it stands in line.

I only turn it on when three things are true: there are millions of elements, the work is pure computation, and I have measured that it is faster. A nightly job sometimes qualifies. In a request handler I leave it off.

When a stream seems slow, look at the number type first. In a rough measurement of 10 million numbers on JDK 21, `IntStream` took about 30 ms and `Stream<Long>` with `reduce` about 73 ms, because every number is wrapped in an object. Switching to `mapToLong` usually gains more than adding `parallel()`. For a few hundred elements, don't think about it.

## When I still write a for loop

For filtering, transforming, grouping and counting, a stream reads faster. I go back to `for` when I have to stop halfway on several conditions, when I'm keeping a running total and changing several variables at once, or when the code inside throws a checked exception.

That last case is often fixed badly. `map(Files::readString)` doesn't compile, because `map` won't let an `IOException` out, so people `catch` it and `return null`, and the broken file disappears from the result. A `for` loop with `throws` on the method is clearer. If it has to stay in the stream, wrap it in an `UncheckedIOException` and keep the original cause.

Once a chain is longer than four or five steps, pull part of it out into a named method. The next reader has only a few seconds for each piece.

## Exercises

### Exercise 1: Prove the parallel version wrong

Take the code from the top of this post. Its author says "same behaviour, faster thanks to parallel", and the 50-order test is green. Write a test that turns it red on every run.

::::deep[Solution to Exercise 1]
Create 100,000 orders worth 1 each and compare the total with a plain `for` loop. One trial gave five results: 90038, 90914, 89912, 86979, and one `ConcurrentModificationException`. Your machine will give different numbers.

The bug comes from threads getting in each other's way, so some runs won't show it. Repeat it 10 times inside the same test and require every run to be right.

Fix it with `groupingBy` as shown above. `groupingBy` stays correct in parallel, because each thread collects into its own map and the maps are merged afterwards. Whether parallel is worth turning on is something to measure first.
::::

### Exercise 2: Every API slows down at 14:00

At 14:00 the p99 of every API goes from 80 ms to 2.5 s, with CPU at only 20%. The `/reprice` endpoint is receiving a batch of 5,000 SKUs. The thread dump shows 9 `ForkJoinPool.commonPool-worker-*` threads standing in `SocketInputStream.read`, coming from the line `skus.parallelStream().map(pricingClient::fetch)`. Why are the other APIs slow too, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The machine has 10 cores, so the common pool has 9 threads, and `/reprice` is holding all 9 to wait for HTTP. Any other API that uses `parallelStream` has to queue. CPU is low because nobody is computing anything; they are all waiting for the network.

In the first 15 minutes, block or limit `/reprice`, or deploy a build without `parallelStream` on that line.

In the long run, waiting on the network needs its own place to run: a separate executor, or virtual threads with a `Semaphore` so that you don't throw all 5,000 calls at the pricing service. Since JDK 24, `Gatherers.mapConcurrent(16, pricingClient::fetch)` does this inside the stream. Add a timeout to the HTTP client too.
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
