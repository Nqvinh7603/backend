---
title: "How do sorted, distinct, limit and skip work in a Stream? What is expensive?"
level: junior
access: free
order: 1200
tags: [stream, sorting]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, heap-priorityqueue-top-k, comparable-vs-comparator, offset-vs-keyset-pagination]
---

## Short answer

All four are **intermediate operations**. **`sorted`** sorts (by `Comparable` or a `Comparator`), **`distinct`** drops duplicates by **`equals`/`hashCode`**, **`limit(n)`** takes the first n elements and **stops early**, **`skip(n)`** drops the first n. `sorted` and `distinct` are **stateful** (they must remember data), so they cost more memory than `limit`/`skip`.

## 1. What does each one do?

```java
List<Integer> xs = List.of(5, 3, 5, 1, 9, 3);
xs.stream().sorted().toList();                    // [1, 3, 3, 5, 5, 9]
xs.stream().distinct().toList();                  // [5, 3, 1, 9] (keeps first-seen order)
xs.stream().limit(2).toList();                    // [5, 3]
xs.stream().skip(4).toList();                     // [9, 3]
users.stream().sorted(Comparator.comparing(User::age).reversed()).toList();
```

## 2. Does call order matter?

Yes, the results differ:

| Pipeline | Meaning |
|---|---|
| `sorted().limit(10)` | the 10 **smallest** elements |
| `limit(10).sorted()` | the **first** 10, then sorted |
| `distinct().limit(5)` | the first 5 distinct values |
| `skip(20).limit(10)` | "page 3" with 10 per page |

Put `filter` **before** `sorted` so there's less to sort.

## 3. Which ones are expensive?

| Operation | Kind | Cost |
|---|---|---|
| `sorted` | stateful, blocking | gathers **all** elements before sorting: O(n log n), O(n) memory |
| `distinct` | stateful | keeps a `HashSet` of values seen |
| `limit` | short-circuit | stops as soon as it has n, works on infinite streams |
| `skip` | light | still walks over the n skipped elements |

`sorted` never stops early: `Stream.iterate(1, i -> i + 1).sorted().limit(3)` runs forever.

## 4. What about de-duplicating by one field?

`distinct()` uses the whole object's `equals`. To de-duplicate by email:

```java
Collection<User> uniqueByEmail = users.stream()
    .collect(toMap(User::email, u -> u, (a, b) -> a, LinkedHashMap::new))
    .values();                                  // keeps the first user per email
```

## Summary

- `sorted` sorts, `distinct` de-duplicates by `equals`/`hashCode`, `limit` takes the head, `skip` drops the head.
- `sorted`/`distinct` are stateful and use memory; `limit` stops early.
- Call order changes the result: `sorted().limit()` differs from `limit().sorted()`.
- `filter` before `sorted`.

## Follow-up questions

- **Top 10 out of several million?** `sorted().limit(10)` still sorts everything; use a size-10 `PriorityQueue` for O(n log k), or let the DB do `ORDER BY ... LIMIT 10`.
- **Paginating a DB result with `skip/limit`?** Wrong place: you've already loaded everything before cutting. Paginate in SQL, and for large tables use keyset instead of `OFFSET`.
- **`sorted()` on objects that aren't `Comparable`?** `ClassCastException` at runtime; pass a `Comparator`.
- **Trap:** "`distinct()` de-duplicates by id." It uses `equals`; if the class doesn't override `equals`, every object is distinct.

::::deep[Parallel streams and encounter order]
- On an ordered parallel stream (from a `List`), `limit`, `skip` and `distinct` must preserve encounter order, which costs synchronization; call `.unordered()` if you don't need order so they run faster.
- `sorted` is stable on ordered streams: equal elements keep their original order.
- Java 9 added `takeWhile`/`dropWhile`: like `limit`/`skip` but driven by a condition, handy for sorted data.
::::
