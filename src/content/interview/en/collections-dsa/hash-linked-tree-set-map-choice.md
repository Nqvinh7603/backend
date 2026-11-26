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

The `Hash*` versions use a hash table: O(1) average operations, no ordering. The `Linked*` versions add a doubly linked list to keep insertion (or access) order, at a small memory cost. The `Tree*` versions are red-black trees: O(log n), always sorted by `Comparable`/`Comparator`, with range queries. Default to `HashMap`/`HashSet` and switch only when you need ordering.

## Deep dive

| | `HashMap` | `LinkedHashMap` | `TreeMap` |
|---|---|---|---|
| Structure | hash table | hash table + linked list | red-black tree |
| get/put | O(1) avg | O(1) avg | O(log n) |
| Order | not guaranteed | insertion or access | by key |
| Key comparison | `hashCode` + `equals` | same as HashMap | `compareTo`/`compare` |
| null key | one | one | no (by default) |

`HashSet`, `LinkedHashSet` and `TreeSet` are wrappers around the matching map.

### TreeMap vs HashMap plus sorting

`TreeMap` (`NavigableMap`) pays off when data **keeps changing** and you need ordered queries repeatedly: `floorKey`, `ceilingKey`, `headMap`, `subMap`. Examples: tiered pricing, time-based schedules, IP range lookup. If you build once and read in order once, `HashMap` plus a single O(n log n) sort is usually faster, because each tree operation incurs several cache misses.

### Intersection and difference of two lists

```java
Set<Long> b = new HashSet<>(listB);
List<Long> both = listA.stream().filter(b::contains).toList();        // intersection
List<Long> onlyA = listA.stream().filter(x -> !b.contains(x)).toList(); // difference
```

Performance trap: `listA.retainAll(listB)` or `removeAll` with `listB` as an `ArrayList` makes each `contains` O(n), O(n·m) in total. Put the lookup side in a `HashSet` to get O(n + m).

## Tips & follow-ups

- Give a concrete use for each: frequency counting (`HashMap`), keeping JSON field order (`LinkedHashMap`), leaderboards / range queries (`TreeMap`).
- Follow-up: `TreeSet` decides duplicates with `compareTo`, not `equals`.
- **Common misconception:** `HashMap` iterates in insertion order. It sometimes looks that way with small integers, but it isn't guaranteed and changes on resize.
