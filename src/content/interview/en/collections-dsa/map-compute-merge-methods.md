---
title: "How do getOrDefault, putIfAbsent, computeIfAbsent and merge differ?"
level: mid
access: pro
order: 320
subtopic: hashmap-inside
tier: extended
tags: [collections, map, java8]
posts: [java-collections-list-set-map]
related: [hashmap-internals, concurrenthashmap-internals]
quiz:
  question: "How does `map.putIfAbsent(k, new ArrayList<>())` differ from `map.computeIfAbsent(k, x -> new ArrayList<>())`?"
  options:
    - "No difference; they are two ways to write the same thing"
    - "`putIfAbsent` returns the new list, `computeIfAbsent` always returns `null`"
    - "`computeIfAbsent` creates a new list even when the key exists"
    - "`putIfAbsent` always creates a list; `computeIfAbsent` only when the key is missing"
  answer: 3
  why: "The argument to `putIfAbsent` is evaluated before the call, so the list is always created; `computeIfAbsent` calls the function only when the key is missing. It also returns the current value, so a multimap fits in one line."
  wrong:
    - "They differ: `new ArrayList<>()` in `putIfAbsent` always runs, and the two return different values when the key is missing."
    - "The reverse: when the key is missing, `putIfAbsent` returns `null` while `computeIfAbsent` returns the new list."
    - "The `computeIfAbsent` lambda is called only when the key is missing; if it exists, nothing is created."
---

## Short answer

The four methods differ in whether they write to the map and when the value is created.

| You need to | Use |
|---|---|
| Read, with a default for a missing key | `getOrDefault` |
| Write a value you already have | `putIfAbsent` |
| Create a value when the key is missing (multimap, cache) | `computeIfAbsent` |
| Combine with the old value (counting, summing) | `merge` |

**3 points to say:**

1. `getOrDefault` only reads, never writes.
2. `computeIfAbsent` creates the value only when the key is missing.
3. `merge` combines with the old value, great for counting.

## 1. Count words with `merge`, group with `computeIfAbsent`

Count the words in "java redis java": the first time it sees `java`, `merge` writes 1; the next time it calls `Integer.sum(1, 1)` and writes 2. No `if (containsKey)` needed.

```java
map.getOrDefault("a", 0);                                // read, no write
map.computeIfAbsent(dept, k -> new ArrayList<>()).add(e); // one-line multimap
counts.merge(word, 1, Integer::sum);                     // count occurrences
```

The middle line groups employees by department. If the department has no list yet, one is created; otherwise you get the existing list, and `add` follows either way.

## 2. `putIfAbsent` creates a new list even when the key exists

Java evaluates arguments before the call, so the `new ArrayList<>()` in `putIfAbsent(k, new ArrayList<>())` runs every time, and the list is thrown away if the key is there. `computeIfAbsent` takes a lambda and calls it only when the key is missing.

They return different things too. For a missing key `putIfAbsent` returns `null`, so chaining `.add(e)` throws a `NullPointerException`. `computeIfAbsent` returns the list it just created.

## 3. The function you pass must not modify the same map

Since Java 9, `HashMap` detects a `computeIfAbsent` function that adds or removes entries in the map being called and throws `ConcurrentModificationException`. If the function given to `compute` or `merge` returns `null`, the entry is removed.

On `ConcurrentHashMap`, `computeIfAbsent` and `merge` are atomic. Other threads writing to the same bucket may have to wait, so don't make an HTTP call or a database query inside that function.

## Follow-up questions

- **Does `getOrDefault` add the key?** No, the map is unchanged.
- **Counting words with streams?** `groupingBy(w -> w, counting())` works too, but `merge` suits counting as you go.
- **Trap:** `putIfAbsent(id, loadFromDb(id))` queries the database on every call, even when the map already holds `id`.
