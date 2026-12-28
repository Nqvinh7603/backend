---
title: "How do Collectors.groupingBy and partitioningBy work? What is a downstream collector?"
level: mid
access: pro
order: 750
subtopic: lambda-streams
tags: [stream, collectors, groupingby]
posts: [lambda-va-stream-api]
related: [java-stream-collectors-tomap-reduce, java-stream-pipeline-lazy-map-flatmap, where-vs-having-group-by]
quiz:
  question: "`orders.stream().collect(partitioningBy(o -> o.amount() > 1000))` when no order is above 1000. What is the resulting map?"
  options:
    - "Only the key `false`, because the `true` group has no elements"
    - "Both keys `true` and `false`; `true` maps to an empty list"
    - "An empty map, since no group matched"
    - "It throws because the `true` group is empty"
  answer: 1
  why: "`partitioningBy` always returns both `true`/`false` keys, even for an empty group. `groupingBy(x -> bool)` only has keys for groups that actually have elements."
  wrong:
    - "That is how `groupingBy` behaves; `partitioningBy` always creates both keys."
    - "The map always has exactly two entries: every order lands under `false`, and `true` is an empty list."
    - "An empty group is valid; it just yields an empty list for that key."
---

## Short answer

`groupingBy` splits elements by key, as `GROUP BY` does in SQL. `partitioningBy` splits them in two by a condition. A downstream collector is the argument that decides what each group becomes.

```mermaid
flowchart TD
  O["orders.stream()"] -->|"groupingBy(status)"| G["status → List of Order"]
  G -->|"downstream counting()"| C["status → Long"]
  G -->|"downstream mapping(...)"| S["status → Set of names"]
  O -->|"partitioningBy(isPaid)"| P["always keys true, false"]
```

**3 points to say:**

1. The default result is `Map<Key, List<T>>`.
2. Add `counting()` and each group becomes a number.
3. `partitioningBy` always has both `true` and `false`.

## 1. Counting per group with `groupingBy` and `counting`

The first statement returns two lists, one for `PAID` and one for `NEW`. A dashboard only needs the numbers, so the second adds `counting()` as the downstream collector, and each group's list is replaced by a `Long`.

```java
Map<Status, List<Order>> byStatus = orders.stream()
    .collect(groupingBy(Order::status));            // {PAID=[...], NEW=[...]}
Map<Status, Long> counts = orders.stream()
    .collect(groupingBy(Order::status, counting())); // {PAID=12, NEW=3}
```

To get the customer names in each group, swap in `mapping(Order::customerName, toSet())`. For sorted keys, put `TreeMap::new` in the middle: `groupingBy(Order::status, TreeMap::new, counting())`.

## 2. `partitioningBy` always has both `true` and `false`

Suppose every user is active. With `groupingBy(User::isActive)` the map has only the key `true`, and `get(false)` returns `null`. With `partitioningBy` the key `false` is still there, holding an empty list.

```java
Map<Boolean, List<User>> parts = users.stream().collect(partitioningBy(User::isActive));
parts.get(false); // never null
```

For a yes/no condition choose `partitioningBy` and skip the `null` check.

## 3. Use `filtering` to keep empty groups

You `filter` for orders above 1000 and then group. Any status without a large order disappears from the map, and the report is one row short. To keep it, filter inside the group: `groupingBy(k, filtering(p, toList()))`, available since Java 9.

## Follow-up questions

- **What if the data is in the database?** Use `GROUP BY` in SQL; don't pull a million rows up just to group them.
- **What does `maxBy` return as a downstream?** An `Optional` per group, which you unwrap to get the element.
- **Trap:** If the classifier returns `null` for one element, the whole `collect` throws `NullPointerException`. Map `null` to a default first.
