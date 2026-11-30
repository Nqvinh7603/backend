---
title: "How do getOrDefault, putIfAbsent, computeIfAbsent and merge differ?"
level: mid
access: free
order: 320
subtopic: hashmap-inside
tags: [collections, map, java8]
posts: [java-collections-list-set-map]
related: [hashmap-internals, concurrenthashmap-internals]
---

## Short answer

**`getOrDefault`** only reads, returning a default for a missing key without changing the map. **`putIfAbsent`** writes an **already created** value if the key is absent. **`computeIfAbsent`** calls the value-creating function **only when the key is missing**, ideal for multimaps and caches. **`merge`** combines a new value with the old one through a function, ideal for counting and accumulating.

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

## Summary

- `getOrDefault`: read. `putIfAbsent`: write a ready value. `computeIfAbsent`: lazy creation. `merge`: combine.
- Multimaps and caches: `computeIfAbsent`; counting: `merge`.
- A function returning `null` can remove the entry.
- On CHM: atomic, but keep the function short.

## Follow-up questions

- **Real examples?** Grouping orders by customer, counting requests per IP, a local cache with `computeIfAbsent`.
- **Why not call the DB inside CHM's `computeIfAbsent`?** The bucket lock is held for the whole call, so other threads on that bucket wait.
- **Trap:** "`putIfAbsent(k, create())` is lazy like `computeIfAbsent`." The argument is always evaluated first, so `create()` always runs.
