---
title: "How do getOrDefault, putIfAbsent, computeIfAbsent and merge differ?"
level: mid
access: free
order: 140
tags: [collections, map, java8]
posts: [java-collections-list-set-map]
related: [hashmap-internals, concurrenthashmap-internals]
---

## Short answer

`getOrDefault` only reads, returning a default when the key is missing, without modifying the map. `putIfAbsent` stores an **already created** value if the key is absent. `computeIfAbsent` calls the value factory **only when** the key is missing — ideal for multimaps and caches. `merge` combines a new value with the existing one through a function — ideal for counting and accumulating.

## Deep dive

```java
Map<String, Integer> count = new HashMap<>();
for (String w : words) count.merge(w, 1, Integer::sum);       // frequency count

Map<String, List<Order>> byCustomer = new HashMap<>();
for (Order o : orders)
    byCustomer.computeIfAbsent(o.customerId(), k -> new ArrayList<>()).add(o);

int n = count.getOrDefault("java", 0);                         // read only
cache.putIfAbsent(key, expensive());   // expensive() ALWAYS runs, even if key exists
```

| Method | Writes? | Value created when | Returns |
|---|---|---|---|
| `getOrDefault` | no | — | value or default |
| `putIfAbsent` | if absent | before the call | old value or `null` |
| `computeIfAbsent` | if absent | only when absent | current value |
| `merge` | always | merge function if present | new value |

### Easy-to-miss details

- If the `computeIfAbsent` function returns `null`, **no** entry is added. If the `merge`/`compute` function returns `null`, the entry is **removed**.
- In a `HashMap`, a key mapped to `null` counts as absent for `putIfAbsent` and `computeIfAbsent`, but `getOrDefault` still returns `null` because the key exists.
- On `ConcurrentHashMap` these methods are **atomic** — they replace the racy check-then-act pattern `if (!map.containsKey(k)) map.put(k, v)`.
- Don't modify the same map inside the function: `HashMap` throws `ConcurrentModificationException`, `ConcurrentHashMap` may throw `IllegalStateException` or deadlock.

## Tips & follow-ups

- Real examples: grouping orders by customer, counting requests per IP, a local cache with `computeIfAbsent`.
- Senior angle: on `ConcurrentHashMap` the `computeIfAbsent` function runs while holding the bucket lock, so keep it short — no DB or HTTP calls.
- **Common misconception:** `putIfAbsent(k, create())` is lazy like `computeIfAbsent`. Arguments are evaluated first, so `create()` always runs.
