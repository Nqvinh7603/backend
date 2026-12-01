---
title: "How do Collectors.groupingBy and partitioningBy work? What is a downstream collector?"
level: mid
access: free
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
---

## Short answer

**`groupingBy(classifier)`** splits elements into a **`Map<K, List<T>>`**, like SQL `GROUP BY`; the second argument is a **downstream collector** that decides what each group becomes. **`partitioningBy(predicate)`** always yields **two groups, `true`/`false`**.

```mermaid
flowchart TD
  O["orders.stream()"] -->|"groupingBy(status)"| G["status → List of Order"]
  G -->|"downstream counting()"| C["status → Long"]
  G -->|"downstream mapping(...)"| S["status → Set of names"]
  O -->|"partitioningBy(isPaid)"| P["always keys true, false"]
```

**3 points to say:**

1. **`groupingBy`** = in-memory `GROUP BY`, giving a **`Map<K, List<T>>`**; the default is `HashMap`, so pass `TreeMap::new` / `LinkedHashMap::new` for key order.
2. The **downstream collector** decides what each group becomes: `counting()`, `summingLong()`, `mapping(f, toSet())`, `maxBy(...)`.
3. **`partitioningBy`** always has **both keys `true`/`false`**; to keep keys of empty groups, use **`filtering`** inside instead of a `filter` before.

## 1. Basic grouping and downstream collectors?

```java
Map<Status, List<Order>> byStatus = orders.stream()
    .collect(groupingBy(Order::status));                            // {PAID=[...], NEW=[...]}

Map<Status, Long> countByStatus = orders.stream()
    .collect(groupingBy(Order::status, counting()));                // {PAID=12, NEW=3}

Map<String, Set<String>> skillsByDept = employees.stream()
    .collect(groupingBy(Employee::dept, mapping(Employee::skill, toSet())));
```

Common downstreams:
- **Counting, arithmetic**: `counting()`, `summingLong()`, `averagingDouble()`.
- **Picking one element**: `maxBy(comparator)` (returns an `Optional`).
- **Transforming**: `mapping(f, toList())`, `filtering(p, ...)`, `flatMapping(...)` (Java 9+).

## 2. Multi-level grouping, ordered keys?

```java
Map<String, Map<Integer, List<Employee>>> byDeptThenAge = employees.stream()
    .collect(groupingBy(Employee::dept, groupingBy(Employee::age)));

Map<Integer, List<User>> byAgeSorted = users.stream()
    .collect(groupingBy(User::age, TreeMap::new, toList()));       // keys sorted
```

By default the result is a `HashMap`, with no key order guarantee.

## 3. How does `partitioningBy` differ from `groupingBy(x -> bool)`?

| Criterion | `partitioningBy` | `groupingBy` with a boolean key |
|---|---|---|
| Keys | always both `true` and `false` | only keys that have elements |
| Empty group | still present, empty list | key missing |
| Intent | clear: split in two | generic |

```java
Map<Boolean, List<User>> parts = users.stream().collect(partitioningBy(User::isActive));
parts.get(false);   // never null
```

## 4. `filter` first, or `filtering` inside?

- **`filter(...)` before `groupingBy`**: a group that loses all its elements **loses its key**.
- **`groupingBy(k, filtering(p, toList()))`**: **keeps the key** with an empty list. Good for reports that must list every status.

## Follow-up questions

- **What if the classifier returns `null`?** `NullPointerException` ("element cannot be mapped to a null key"); map `null` to a default value first.
- **Should you load DB data and then `groupingBy`?** Usually not: SQL `GROUP BY` returns a few result rows instead of pulling a million records over the network.
- **What about parallel streams?** `groupingByConcurrent` collects into a `ConcurrentHashMap`; faster, but element order within groups is lost.
- **Trap:** "`maxBy` returns the element directly." It returns an `Optional`; use `collectingAndThen(maxBy(...), Optional::get)` when you're sure groups aren't empty.
