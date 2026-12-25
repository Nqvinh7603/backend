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

The four methods differ in two ways: **whether they write to the map** and **when the value is created**.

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

## 1. How is each one used?

Like a roll-call sheet: `getOrDefault` only looks; `putIfAbsent` writes the name even though you prepared the paper anyway; `computeIfAbsent` fetches paper only when the name is missing; `merge` adds to the existing number.

```java
map.getOrDefault("a", 0);                                // read, no write
map.computeIfAbsent(dept, k -> new ArrayList<>()).add(e); // one-line multimap
counts.merge(word, 1, Integer::sum);                     // count occurrences
```

## 2. How does `putIfAbsent` differ from `computeIfAbsent`?

- `putIfAbsent(k, new ArrayList<>())`: the argument is evaluated **before the call**, so the list is always created even if the key exists.
- `computeIfAbsent(k, x -> new ArrayList<>())`: calls the function **only when the key is missing** and returns the current value.

## 3. Which details are easy to get wrong?

- A `compute`/`merge` function returning `null` **removes** the entry.
- Don't modify the same map inside the function you pass.
- On `ConcurrentHashMap` these methods are atomic, so keep the function short.

## Follow-up questions

- **Does `getOrDefault` add the key?** No, the map is unchanged.
- **Counting words with streams?** `groupingBy(w -> w, counting())` works too, but `merge` suits counting as you go.
- **Trap:** "`putIfAbsent` only creates the object when the key is missing." The argument is always evaluated first, so the object is always created.
