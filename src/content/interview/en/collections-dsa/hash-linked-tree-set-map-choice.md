---
title: "How do HashSet/HashMap, LinkedHashSet/LinkedHashMap and TreeSet/TreeMap differ, and which do you pick?"
level: junior
access: free
order: 150
subtopic: choose-collection
tags: [collections, set, map]
posts: [java-collections-list-set-map, treemap-comparator-va-iterator, cay-va-heap-cho-phong-van]
related: [equals-hashcode-contract, hashmap-internals, comparable-vs-comparator, lru-cache-linkedhashmap]
quiz:
  question: "You need a map from timestamp to event; events arrive out of time order, and you often ask for all events between 9:00 and 10:00. What do you pick?"
  options:
    - "`HashMap`, since O(1) is always fastest"
    - "`TreeMap`, using `subMap(from, to)` on the sorted keys"
    - "`LinkedHashMap`, since keeping order is enough"
    - "A `HashSet` of timestamp–event pairs"
  answer: 1
  why: "`TreeMap` keeps keys sorted, so a range query costs O(log n + k). `LinkedHashMap` only remembers insertion order, not key order, and `HashMap` has to scan everything."
---

## Short answer

**`Hash*`** is a hash table: **O(1) average, no order**. **`Linked*`** adds a linked list to **keep insertion order** (or access order). **`Tree*`** is a red-black tree: **O(log n), sorted by key**, with range queries.

```mermaid
flowchart TD
  N["Need a Map or Set"] --> O{"What order?"}
  O -->|"None"| H["HashMap / HashSet<br/>O(1) average"]
  O -->|"Insertion order"| L["LinkedHashMap<br/>LinkedHashSet"]
  O -->|"Sorted by key, range"| T["TreeMap / TreeSet<br/>O(log n)"]
```

**3 points to say:**

1. **Hash**: fast, no order; **Linked**: keeps **insertion order**; **Tree**: **sorted by key**, O(log n).
2. Default to **`HashMap`/`HashSet`**; switch only when you need an order.
3. **`TreeMap`** when data keeps changing and you need **range queries**; repeated `contains` on a `List` is **O(n·m)**, switch to a **`HashSet`** for O(n + m).

## 1. How do the three differ?

| Criterion | `HashMap` | `LinkedHashMap` | `TreeMap` |
|---|---|---|---|
| Structure | hash table | hash table + linked list | red-black tree |
| get/put | O(1) average | O(1) average | O(log n) |
| Order | not guaranteed | insertion or access | by key |
| Key comparison | `hashCode` + `equals` | like HashMap | `compareTo`/`compare` |
| `null` key | one | one | no (by default) |

`HashSet`, `LinkedHashSet` and `TreeSet` simply wrap the matching map: the element is the key, the value is one shared dummy object.

```java
List<String> in = List.of("C", "A", "B");
new HashSet<>(in);        // [A, B, C] or another order: not guaranteed
new LinkedHashSet<>(in);  // [C, A, B] (insertion order)
new TreeSet<>(in);        // [A, B, C] (sorted by key)
```

## 2. An example for each?

- **`HashMap`**: frequency counts, lookup caches by id.
- **`LinkedHashMap`**: preserving JSON field order, an LRU cache (access order).
- **`TreeMap`**: leaderboards, tiered price tables, time-based schedules, IP range lookups.

## 3. When is `TreeMap` better than `HashMap` plus a sort?

`TreeMap` (`NavigableMap`) pays off when data **changes constantly** and you query in order **many times**: `floorKey`, `ceilingKey`, `headMap`, `subMap`.

```java
var prices = new TreeSet<>(List.of(1, 3, 5, 7, 9));
prices.subSet(3, 8);   // [3, 5, 7]  (from 3, up to but not including 8)
prices.headSet(5);     // [1, 3]
prices.floor(6);       // 5 (largest ≤ 6)
```

Built once and read in order once, `HashMap` + an O(n log n) sort is usually faster: every tree operation costs many cache misses.

## 4. Fast intersection and difference of two lists?

```java
Set<Long> b = new HashSet<>(listB);
List<Long> both  = listA.stream().filter(b::contains).toList();        // intersection
List<Long> onlyA = listA.stream().filter(x -> !b.contains(x)).toList(); // difference
```

**Trap**: `listA.retainAll(listB)` or `removeAll` with `listB` an `ArrayList` makes each `contains` O(n), **O(n·m)** total. Put the lookup side in a `HashSet` for **O(n + m)**.

## Follow-up questions

- **How does `TreeSet` decide duplicates?** By `compareTo`/`compare`, not `equals`.
- **What do your own objects need?** `Hash*` needs consistent `equals` + `hashCode`; `Tree*` needs `Comparable` or a `Comparator`, otherwise the first add throws `ClassCastException`.
- **Does `TreeMap` accept a `null` key?** Not with natural ordering (`NullPointerException`); `null` values are fine.
- **Need a sorted map shared by many threads?** `ConcurrentSkipListMap`/`ConcurrentSkipListSet`, not a `TreeMap` wrapped in `synchronizedMap`.
- **How does `LinkedHashMap` make an LRU?** Enable access order (`accessOrder = true`) and override `removeEldestEntry`.
- **Trap:** "`HashMap` iterates in insertion order." It sometimes looks that way with small numbers, but it isn't guaranteed and changes on resize.
