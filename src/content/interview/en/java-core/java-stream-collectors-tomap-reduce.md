---
title: "What happens when Collectors.toMap hits a duplicate key? How do reduce, collect and toList() differ?"
level: mid
access: pro
order: 760
subtopic: lambda-streams
tier: extended
tags: [stream, collectors]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, parallel-stream-and-stream-performance]
quiz:
  question: "`users.stream().collect(Collectors.toMap(User::email, u -> u))` and two users share an email. What happens?"
  options:
    - "It throws `IllegalStateException` unless you pass a merge function"
    - "It keeps the last element, since it overwrites like `Map.put`"
    - "It keeps the first element and drops the duplicate"
    - "It collects the duplicate elements into a `List` for that key"
  answer: 0
  why: "Two-argument `toMap` does not resolve duplicate keys; it throws. Pass a third argument such as `(a, b) -> a`; to collect them into lists, use `groupingBy`."
  wrong:
    - "Two-argument `toMap` does not overwrite silently; to keep the last one, pass `(a, b) -> b`."
    - "Duplicates are never skipped silently; to keep the first one, pass `(a, b) -> a`."
    - "That is what `groupingBy` does; `toMap` keeps exactly one value per key."
---

## Short answer

`Collectors.toMap(key, value)` **throws `Duplicate key`** when two elements share a key; to handle it, pass a **merge function** (third argument).

```mermaid
flowchart TD
  Q["How many elements per key?"] -->|"exactly one"| T["toMap(k, v)"]
  T -->|"duplicate slips in"| X["IllegalStateException"]
  Q -->|"may repeat"| M["toMap(k, v, merge)"]
  Q -->|"many"| G["groupingBy + downstream"]
```

**3 points to say:**

1. Many elements per key: use `groupingBy`.
2. `reduce` combines into one value, like a total.
3. `Stream.toList()` returns a list you can't change.

## 1. How do you handle duplicate keys in `toMap`?

Like a phone book: if two people share a number, you must decide whom to keep.

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a,              // on a duplicate keep the first
             LinkedHashMap::new));     // keep the order
```

## 2. When do you use `reduce`?

```java
BigDecimal total = orders.stream()
    .map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add); // total; empty gives 0
```

To gather into a list, map or joined string, use `collect` (`toList()`, `joining()`), not `reduce`.

## 3. How does `toList()` differ from `Collectors.toList()`?

| | `Stream.toList()` | `Collectors.toList()` |
|---|---|---|
| Changeable | No | Currently yes |

Switching everything to `toList()` can break code that `add`s to the result.

## Follow-up questions

- **Is a duplicate key an error or normal?** Ask the business; sometimes throwing is right.
- **What about a `null` value in `toMap`?** It throws `NullPointerException`; filter it out or replace it with a default first.
- **Trap:** "`Collectors.toList()` always returns `ArrayList`." The spec promises no specific type; it is just the current implementation.
