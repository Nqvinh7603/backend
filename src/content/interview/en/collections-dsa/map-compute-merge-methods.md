---
title: "How do getOrDefault, putIfAbsent, computeIfAbsent and merge differ?"
level: mid
access: free
order: 320
subtopic: hashmap-inside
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

1. **`getOrDefault`** only reads; **`putIfAbsent`** writes an **already created** value, so its argument is always evaluated.
2. **`computeIfAbsent`** calls the function **only when the key is missing**: ideal for multimaps and caches.
3. **`merge`** combines with the old value for counting and summing; on `ConcurrentHashMap` these methods are **atomic**.

## 1. How is each method used?

```java
Map<String, Integer> count = new HashMap<>();
for (String w : words) count.merge(w, 1, Integer::sum);       // word frequency

Map<String, List<Order>> byCustomer = new HashMap<>();
for (Order o : orders)
    byCustomer.computeIfAbsent(o.customerId(), k -> new ArrayList<>()).add(o);

int n = count.getOrDefault("java", 0);                         // read only
cache.putIfAbsent(key, expensive());   // expensive() ALWAYS runs, even if the key exists
```

## 2. How do they differ?

| Method | Writes the map? | Value created when | Returns |
|---|---|---|---|
| `getOrDefault` | no | never | value or default |
| `putIfAbsent` | if absent | before the call | old value or `null` |
| `computeIfAbsent` | if absent | only when absent | current value |
| `merge` | always | merge function if present | new value |

## 3. Which details are easy to get wrong?

- **A function returning `null`**: in `computeIfAbsent` it adds **no** entry; in `merge`/`compute` it **removes** the entry.
- **`null` values in a `HashMap`**: `putIfAbsent` and `computeIfAbsent` treat them as absent, but `getOrDefault` still returns `null` because the key exists.
- **Don't modify the same map** inside the function: `HashMap` throws `ConcurrentModificationException`, `ConcurrentHashMap` may throw `IllegalStateException` or deadlock.

## 4. What about `ConcurrentHashMap`?

- These methods are **atomic**, replacing the racy "check-then-act" pattern:

```java
if (!map.containsKey(k)) map.put(k, v);   // race: two threads both see it missing
map.putIfAbsent(k, v);                    // atomic
```

- The `computeIfAbsent` function runs **while holding the bucket lock**: keep it short, no DB/HTTP calls.

## Follow-up questions

- **Real examples?** Grouping orders by customer, counting requests per IP, a local cache with `computeIfAbsent`.
- **Why not call the DB inside CHM's `computeIfAbsent`?** The bucket lock is held for the whole call, so other threads on that bucket wait.
- **Trap:** "`putIfAbsent(k, create())` is lazy like `computeIfAbsent`." The argument is always evaluated first, so `create()` always runs.
