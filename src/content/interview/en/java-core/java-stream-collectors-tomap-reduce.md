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

`Collectors.toMap(key, value)` throws `IllegalStateException: Duplicate key` when two elements share a key. To accept duplicates, pass a merge function as the third argument.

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

## 1. `toMap` throws `Duplicate key` when two users share an email

Code that indexes users by email works on a dev machine, then production throws `IllegalStateException: Duplicate key an@example.com`. Two-argument `toMap` won't choose which user to keep, so you say it with a merge function:

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a,              // on a duplicate keep the first
             LinkedHashMap::new));     // keep the order
```

Before adding `(a, b) -> a`, ask whether emails are allowed to repeat. If they aren't, let it throw, because the merge function would hide bad data. To keep both users, use `groupingBy(User::email)`, which gives a `List` per key.

## 2. `reduce` for totals, `collect` for gathering elements

```java
BigDecimal total = orders.stream()
    .map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add); // total; empty gives 0
```

`reduce` takes two values, returns a new one, and repeats until the end. Use it to build a list and every step has to create a new list, while changing the old list in place goes wrong in a parallel stream. Gathering into a list, map or joined string is a job for `collect`, which fills a mutable container as it goes.

## 3. `Stream.toList()` returns a list you can't `add` to

Replace every `collect(Collectors.toList())` with the shorter `toList()` and any code that `add`s to the result will throw `UnsupportedOperationException`. Default to `toList()`; when you need to change the list, say so with `Collectors.toCollection(ArrayList::new)`.

## Follow-up questions

- **What about a `null` value in `toMap`?** It throws `NullPointerException`, even with a merge function. Filter it out or replace it with a default first.
- **What does `reduce` return without an initial value?** An `Optional`, because the stream may be empty.
- **Trap:** Relying on `Collectors.toList()` to return an `ArrayList`. The docs promise neither the type nor that you can change it; that is only how it works today.
