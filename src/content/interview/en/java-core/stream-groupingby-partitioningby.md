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

**`groupingBy`** splits elements into groups, like `GROUP BY` in SQL. **`partitioningBy`** splits in two by a condition and **always has both `true` and `false` groups**.

```mermaid
flowchart TD
  O["orders.stream()"] -->|"groupingBy(status)"| G["status → List of Order"]
  G -->|"downstream counting()"| C["status → Long"]
  G -->|"downstream mapping(...)"| S["status → Set of names"]
  O -->|"partitioningBy(isPaid)"| P["always keys true, false"]
```

**3 points to say:**

1. The default result is `Map<Key, List<T>>`.
2. The second argument decides what each group becomes, like `counting()`.
3. An empty group still has its key in `partitioningBy`.

## 1. How does basic grouping work?

Like sorting students by class: one list per class.

```java
Map<Status, List<Order>> byStatus = orders.stream()
    .collect(groupingBy(Order::status));            // {PAID=[...], NEW=[...]}
Map<Status, Long> counts = orders.stream()
    .collect(groupingBy(Order::status, counting())); // {PAID=12, NEW=3}
```

For keys in order, pass `TreeMap::new`.

## 2. How does `partitioningBy` differ from `groupingBy(x -> boolean)`?

| | `partitioningBy` | `groupingBy` with a boolean key |
|---|---|---|
| Keys | always `true` and `false` | only groups with elements |
| Empty group | present, empty list | no key |

```java
Map<Boolean, List<User>> parts = users.stream().collect(partitioningBy(User::isActive));
parts.get(false); // never null
```

## 3. Filter before or inside the group?

- `filter` before `groupingBy`: a group that ends up empty loses its key.
- `groupingBy(k, filtering(p, toList()))`: keeps the key with an empty list, good for reports.

## Follow-up questions

- **What if the data is in the database?** Use `GROUP BY` in SQL; don't pull a million rows up just to group them.
- **What if the classifier returns `null`?** It throws `NullPointerException`; map `null` to a default first.
- **Trap:** "`maxBy` returns the element." It returns an `Optional`.
