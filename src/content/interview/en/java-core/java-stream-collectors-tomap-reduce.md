---
title: "What happens when Collectors.toMap hits a duplicate key? How do reduce, collect and toList() differ?"
level: mid
access: pro
order: 1080
tags: [stream, collectors]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, parallel-stream-and-stream-performance]
---

## Short answer

`Collectors.toMap(k, v)` throws `IllegalStateException: Duplicate key` when two elements share a key; pass a merge function (third argument) to handle it, and a fourth argument to choose the map type. `reduce` combines elements immutably into one value, while `collect` accumulates into a mutable container such as a `List`, `Map` or `StringBuilder`. `Stream.toList()` (Java 16) returns an unmodifiable list, unlike `Collectors.toList()`, which currently returns a mutable `ArrayList`.

## Deep dive

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a.updatedAt().isAfter(b.updatedAt()) ? a : b,  // merge
             LinkedHashMap::new));                                     // keep order

Map<Status, List<Order>> grouped = orders.stream()
    .collect(Collectors.groupingBy(Order::status));   // many per key: use groupingBy

BigDecimal total = orders.stream().map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add);         // reduce: immutable values
```

Note: `toMap` also throws `NullPointerException` on a `null` value (it uses `Map.merge`).

### reduce or collect
Use `reduce` for associative combinations of immutable values (sum, max). Using `reduce` to concatenate strings or append to lists creates a new object at every step, O(n²); that's the job of `collect(Collectors.joining())` or `toList()`.

### Is a bulk replace of collect(toList()) with toList() safe?
Not entirely. `toList()` returns an unmodifiable list (`add`/`sort` throw `UnsupportedOperationException`) and allows `null` elements (unlike `List.copyOf`). Any code that later mutates the list breaks at runtime, so review call sites or run the tests before replacing.

## Tips & follow-ups

- Bonus points: ask "is a duplicate key a data bug or a valid case?" before choosing a merge function; sometimes throwing is the right behaviour.
- Follow-up: `groupingBy` with downstream collectors (`counting()`, `mapping()`, `summingLong()`).
- `Collectors.toMap` returns a `HashMap` by default, with no ordering guarantee.
- **Common misconception:** `Collectors.toList()` always returns an `ArrayList`. The spec makes no promise about the type; it's just the current implementation.
