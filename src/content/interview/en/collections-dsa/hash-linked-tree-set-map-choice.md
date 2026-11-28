---
title: "How do HashSet/HashMap, LinkedHashSet/LinkedHashMap and TreeSet/TreeMap differ, and which do you pick?"
level: junior
access: free
order: 50
tags: [collections, set, map]
posts: [java-collections-list-set-map, treemap-comparator-va-iterator, cay-va-heap-cho-phong-van]
related: [equals-hashcode-contract, hashmap-internals, comparable-vs-comparator, lru-cache-linkedhashmap]
---

## Short answer

The **`Hash*`** versions use a hash table: **O(1) on average, no order**. The **`Linked*`** versions add a doubly linked list to **keep insertion order** (or access order), at a little extra memory. The **`Tree*`** versions are red-black trees: **O(log n), always sorted by key**, with range queries. Default to **`HashMap`/`HashSet`** and switch only when you need order.

## 1. How do the three differ?

| Criterion | `HashMap` | `LinkedHashMap` | `TreeMap` |
|---|---|---|---|
| Structure | hash table | hash table + linked list | red-black tree |
| get/put | O(1) average | O(1) average | O(log n) |
| Order | not guaranteed | insertion or access | by key |
| Key comparison | `hashCode` + `equals` | like HashMap | `compareTo`/`compare` |
| `null` key | one | one | no (by default) |

`HashSet`, `LinkedHashSet` and `TreeSet` simply wrap the matching map.

## 2. An example for each?

- **`HashMap`**: frequency counts, lookup caches by id.
- **`LinkedHashMap`**: preserving JSON field order, an LRU cache (access order).
- **`TreeMap`**: leaderboards, tiered price tables, time-based schedules, IP range lookups.

## 3. When is `TreeMap` better than `HashMap` plus a sort?

`TreeMap` (`NavigableMap`) pays off when data **changes constantly** and you query in order **many times**: `floorKey`, `ceilingKey`, `headMap`, `subMap`.

Built once and read in order once, `HashMap` + an O(n log n) sort is usually faster: every tree operation costs many cache misses.

## 4. Fast intersection and difference of two lists?

```java
Set<Long> b = new HashSet<>(listB);
List<Long> both  = listA.stream().filter(b::contains).toList();        // intersection
List<Long> onlyA = listA.stream().filter(x -> !b.contains(x)).toList(); // difference
```

**Trap**: `listA.retainAll(listB)` or `removeAll` with `listB` an `ArrayList` makes each `contains` O(n), **O(n·m)** total. Put the lookup side in a `HashSet` for **O(n + m)**.

## Summary

- Hash: fast, unordered. Linked: insertion order. Tree: sorted by key.
- Default to `HashMap`/`HashSet`.
- `TreeMap` when data changes constantly and you need range queries.
- For repeated lookups, use a `HashSet`.

## Follow-up questions

- **How does `TreeSet` decide duplicates?** By `compareTo`/`compare`, not `equals`.
- **How does `LinkedHashMap` make an LRU?** Enable access order (`accessOrder = true`) and override `removeEldestEntry`.
- **Trap:** "`HashMap` iterates in insertion order." It sometimes looks that way with small numbers, but it isn't guaranteed and changes on resize.
