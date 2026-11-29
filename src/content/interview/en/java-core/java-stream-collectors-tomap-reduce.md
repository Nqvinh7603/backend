---
title: "What happens when Collectors.toMap hits a duplicate key? How do reduce, collect and toList() differ?"
level: mid
access: pro
order: 750
subtopic: lambda-streams
tags: [stream, collectors]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, parallel-stream-and-stream-performance]
---

## Short answer

`Collectors.toMap(k, v)` **throws `IllegalStateException: Duplicate key`** when two elements share a key; pass **a merge function** (third argument) to handle it. **`reduce` combines immutable values** into one value; **`collect` accumulates into a mutable container** (`List`, `Map`, `StringBuilder`). **`Stream.toList()` returns an unmodifiable list**, unlike `Collectors.toList()`.

## 1. How do you handle duplicate keys in `toMap`?

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a.updatedAt().isAfter(b.updatedAt()) ? a : b,  // merge: keep the newer
             LinkedHashMap::new));                                     // map type, keeps order
```

- **Argument 3**: the merge function for duplicate keys.
- **Argument 4**: the map type; the default is `HashMap`, with no order guarantee.
- **`null` values**: `toMap` throws `NullPointerException` (it uses `Map.merge` internally).

## 2. What if there are many elements per key?

```java
Map<Status, List<Order>> grouped = orders.stream()
    .collect(Collectors.groupingBy(Order::status));
Map<Status, Long> counts = orders.stream()
    .collect(Collectors.groupingBy(Order::status, Collectors.counting()));
```

Common downstream collectors: `counting()`, `mapping()`, `summingLong()`.

## 3. `reduce` or `collect`?

```java
BigDecimal total = orders.stream().map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add);   // reduce: immutable values

Optional<Order> biggest = orders.stream()
    .reduce((a, b) -> a.amount().compareTo(b.amount()) >= 0 ? a : b);  // no identity: returns Optional
```

- **With an identity** (`ZERO`): an empty stream returns the identity. **Without one**: you get an `Optional`.
- The three-argument `reduce(identity, accumulator, combiner)` handles a result type different from the element type, but `map(...).reduce(...)` or `collect` usually reads better.
- The identity must be **neutral** (`0` for addition, `1` for multiplication). `reduce(10, Integer::sum)` on a parallel stream adds 10 to **every** chunk, giving a wrong result.

| Criterion | `reduce` | `collect` |
|---|---|---|
| Combines into | one immutable value | a mutable container |
| Good for | sums, max, associative operations | lists, maps, string joining |
| Joining strings / adding to a list | O(n²), new object at every step | `joining()`, `toList()` |

## 4. Is replacing every `collect(toList())` with `toList()` safe?

Not entirely.

| Criterion | `Stream.toList()` (Java 16) | `Collectors.toList()` |
|---|---|---|
| Modifiable | No (`UnsupportedOperationException`) | Currently an `ArrayList`, modifiable |
| `null` elements | Allowed (unlike `List.copyOf`) | Allowed |

Any code that later modifies the list breaks at runtime. Review the call sites or run tests before switching.

## Summary

- `toMap` throws on duplicate keys; pass a merge function.
- Many elements per key: `groupingBy` + a downstream collector.
- `reduce` for immutable values; `collect` for containers.
- `toList()` is unmodifiable; `Collectors.toList()` is modifiable (in the current implementation).

## Follow-up questions

- **How do you choose the merge function?** Ask "is a duplicate key bad data or valid?"; sometimes throwing is the right behavior.
- **Want to keep order in the map?** Pass `LinkedHashMap::new` as the fourth argument.
- **Trap:** "`Collectors.toList()` always returns an `ArrayList`." The spec promises no type; that's just the current implementation.
