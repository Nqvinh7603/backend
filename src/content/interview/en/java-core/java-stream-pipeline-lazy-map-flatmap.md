---
title: "How does a Stream work: intermediate vs terminal operations, laziness, and map vs flatMap?"
level: junior
access: free
order: 720
subtopic: lambda-streams
tags: [stream, lambda]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-collectors-tomap-reduce, heap-priorityqueue-top-k]
quiz:
  question: "`Stream.of(1, 2, 3).map(x -> { System.out.println(x); return x; });` (nothing after it) prints what?"
  options:
    - "`1 2 3`, because `map` runs on each element immediately"
    - "`1`, then it stops and waits for a terminal operation"
    - "Nothing: with no terminal operation the pipeline never runs"
    - "It throws `IllegalStateException` for the missing terminal operation"
  answer: 2
  why: "Intermediate operations like `map` are lazy and only recorded. Elements flow through the pipeline only when a terminal operation (`toList`, `forEach`...) runs."
---

## Short answer

A stream pipeline has a **source**, **intermediate operations** that are only recorded, and **one terminal operation** that actually runs it. Thanks to **laziness**, elements flow through one at a time and can stop early.

```mermaid
flowchart TD
  S["Source: orders.stream()"] --> F["filter, map, flatMap<br/>only recorded"]
  F --> T["Terminal operation<br/>toList, count"]
  T -->|"triggers"| R["Each element<br/>goes through pipeline"]
  R -->|"limit, findFirst"| D["Stop early"]
```

**3 points to say:**

1. **Intermediate operations are lazy**: the pipeline runs only when a **terminal operation** is called, fused into **a single pass**.
2. **Short-circuit** operations (`limit`, `findFirst`, `anyMatch`) stop early; **stateful** ones (`sorted`, `distinct`) must buffer data.
3. **`map` is 1 → 1**, **`flatMap` is 1 → 0..n then flattened**; a stream **can be used only once**.

## 1. What does a pipeline look like?

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)          // intermediate
    .map(Order::customer)                  // 1 → 1
    .flatMap(c -> c.emails().stream())     // 1 → 0..n, flattened
    .distinct()
    .limit(10)                             // short-circuit
    .toList();                             // terminal: only now does it run
```

## 2. What does laziness buy you?

- **No intermediate collections**: each element goes through the whole pipeline before the next one (except stateful operations like `sorted`, `distinct`).
- **Short-circuiting**: `findFirst`, `anyMatch`, `limit` stop as soon as they have enough, so infinite streams (`Stream.iterate`) work.
- **No terminal operation, nothing runs**: `peek`/`map` are never called, a common debugging surprise.

## 3. How do `map` and `flatMap` differ?

| Criterion | `map` | `flatMap` |
|---|---|---|
| Each element becomes | exactly 1 element | a stream (0..n elements) |
| Result | `Stream<R>` | a flattened stream |
| Example | `Order::customer` | all order lines from a list of orders |

`Optional.flatMap` is the same idea: use it when the getter returns an `Optional`.

## 4. How does a stream differ from a collection?

- **A collection stores data**; **a stream is one pass** over data.
- A stream **can be used only once**: a second terminal operation throws `IllegalStateException`.
- To traverse again, create a new stream from the source, or keep a `Supplier<Stream<T>>`.

## Follow-up questions

- **Where do streams come from?** `list.stream()`, `Stream.of(a, b)`, `Arrays.stream(arr)`, `IntStream.range(0, n)`, `Files.lines(path)` (close it with try-with-resources).
- **Only need "is there any?"** Use `anyMatch`/`allMatch`/`noneMatch` instead of `filter(...).count() > 0`: they stop early. Note that `allMatch` on an empty stream returns `true`.
- **What is a stateful operation?** `sorted` and `distinct` must gather data, losing the streaming advantage and using memory.
- **`findFirst` vs `findAny`?** `findFirst` follows encounter order; `findAny` returns any element, faster on parallel streams when order doesn't matter.
- **Are side effects in lambdas OK?** Avoid modifying outside lists inside `map`, especially in parallel.
- **Is `sorted().limit(10)` different from `limit(10).sorted()`?** The first gives the 10 smallest (still sorting the whole stream); the second takes the first 10 and then sorts them.
- **Trap:** "Each intermediate operation walks the whole list." The steps are fused into one pass.

::::deep[sorted, distinct, limit, skip: costs and traps]
| Operation | Kind | Cost |
|---|---|---|
| `sorted` | stateful, blocking | collects **every** element before sorting: O(n log n), O(n) memory |
| `distinct` | stateful | keeps a `HashSet`, dedupes by `equals`/`hashCode` |
| `limit` | short-circuit | stops as soon as it has n, works on infinite streams |
| `skip` | light | still walks past the n skipped elements |

- `sorted` never stops early: `Stream.iterate(1, i -> i + 1).sorted().limit(3)` runs forever. Put `filter` before `sorted`.
- Top 10 out of millions: a `PriorityQueue` of size 10 (O(n log k)), or let the DB do `ORDER BY ... LIMIT 10`.
- `distinct()` uses the whole object's `equals`; to dedupe by one field use `toMap(User::email, u -> u, (a, b) -> a, LinkedHashMap::new).values()`.
- Paging with `skip/limit` over a list loaded from the DB is the wrong layer: you already pulled everything back before cutting.
- On an ordered parallel stream, `limit`/`skip`/`distinct` pay for coordination; call `.unordered()` if order doesn't matter.
::::
