---
title: "How does a Stream work: intermediate vs terminal operations, laziness, and map vs flatMap?"
level: junior
access: free
order: 1020
tags: [stream, lambda]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-collectors-tomap-reduce]
---

## Short answer

A stream pipeline has a source, intermediate operations (`filter`, `map`, `flatMap`, `sorted`) that return a new stream and are only recorded, and one terminal operation (`collect`, `forEach`, `count`, `findFirst`) that actually triggers processing. Because it's lazy, elements flow through the steps one at a time and processing can stop early (short-circuit). `map` turns each element into exactly one element; `flatMap` turns each element into a stream and flattens the result.

## Deep dive

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)          // intermediate
    .map(Order::customer)                  // 1 → 1
    .flatMap(c -> c.emails().stream())     // 1 → 0..n, flattened
    .distinct()
    .limit(10)                             // short-circuit
    .toList();                             // terminal: only now does it run
```

### What laziness actually buys you
- No intermediate collections between steps; each element goes through the whole pipeline before the next one (except stateful operations like `sorted`, `distinct`).
- Short-circuiting: `findFirst`, `anyMatch`, `limit` stop as soon as they have enough, so infinite streams (`Stream.iterate`) work.
- Without a terminal operation, `peek`/`map` never run, a classic debugging surprise.

### Stream vs Collection
A collection stores data; a stream is a single traversal over it. A stream is single-use: a second terminal operation throws `IllegalStateException`. To traverse again, create a new stream from the source (or keep a `Supplier<Stream<T>>`).

`findFirst` returns the first element in encounter order; `findAny` may return any element and is cheaper on parallel streams when order doesn't matter.

## Tips & follow-ups

- Real `flatMap` examples: collecting all order lines from a list of orders, or `Optional.flatMap` when a getter returns an `Optional`.
- Follow-up: "What is a stateful operation?" → `sorted`, `distinct` must buffer data, losing the streaming advantage and costing memory.
- Avoid side effects in lambdas (mutating an outside list inside `map`), especially in parallel.
- **Common misconception:** each intermediate operation loops over the whole list. In fact the steps are fused into a single pass.
