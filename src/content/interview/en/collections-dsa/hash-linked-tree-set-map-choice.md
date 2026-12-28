---
title: "How do HashSet/HashMap, LinkedHashSet/LinkedHashMap and TreeSet/TreeMap differ, and which do you pick?"
level: junior
access: pro
order: 150
subtopic: choose-collection
tags: [collections, set, map]
posts: [java-collections-list-set-map, treemap-comparator-va-iterator, cay-va-heap-cho-phong-van]
related: [equals-hashcode-contract, hashmap-internals, comparable-vs-comparator, lru-cache-linkedhashmap]
quiz:
  question: "You need a map from timestamp to event; events arrive out of time order, and you often ask for all events from 9:00 up to, but not including, 10:00. What do you pick?"
  options:
    - "`HashMap`, since O(1) is always fastest"
    - "`TreeMap`, using `subMap(from, to)` on the sorted keys"
    - "`LinkedHashMap`, since keeping order is enough"
    - "A `HashSet` of timestamp–event pairs"
  answer: 1
  why: "`TreeMap` keeps keys sorted, so a range query costs O(log n + k). `LinkedHashMap` only remembers insertion order, not key order, and `HashMap` has to scan everything."
  wrong:
    - "O(1) holds for one exact key. For a range query a `HashMap` must scan every entry."
    - "`LinkedHashMap` keeps insertion order, and events arrive out of time order, so that order is useless for the 9 to 10 range."
    - "A `HashSet` has no order and no lookup by time; a range query still scans everything."
---

## Short answer

The `Hash*` types are the fastest, O(1), and keep no order. `Linked*` types are O(1) too and remember insertion order. `Tree*` types cost O(log n), and in return keys stay sorted and you can query a range.

```mermaid
flowchart TD
  N["Need a Map or Set"] --> O{"What order?"}
  O -->|"None"| H["HashMap / HashSet<br/>O(1) average"]
  O -->|"Insertion order"| L["LinkedHashMap<br/>LinkedHashSet"]
  O -->|"Sorted by key, range"| T["TreeMap / TreeSet<br/>O(log n)"]
```

**3 points to say:**

1. Default to `HashMap`, `HashSet`.
2. Need insertion order: `LinkedHashMap`.
3. Need sorting or range queries: `TreeMap`.

## 1. Key order in `HashMap`, `LinkedHashMap` and `TreeMap`

Insert `lan`, `binh`, `an` and print the keys. `HashMap` prints `[lan, an, binh]`: the hash decides the order, and it can change when the table grows. `LinkedHashMap` prints `[lan, binh, an]`, the insertion order, because its entries are also linked into a list. `TreeMap` prints `[an, binh, lan]`, because it keeps keys in a red-black tree.

The three `Set` types behave the same way, since each one has the matching `Map` inside.

Start with `HashMap`. If an API returns JSON and the fields must come out in the order you added them, switch to `LinkedHashMap`, which uses a little more memory for the links.

## 2. Range queries with `TreeMap`

To find every event from 9:00 up to 10:00, a `HashMap` has to scan all its entries. A `TreeMap` goes straight to 9:00 and stops when it reaches 10:00, which costs O(log n + k), where k is the number of events returned:

```java
TreeMap<LocalTime, Event> byTime = new TreeMap<>();
byTime.subMap(LocalTime.of(9, 0), LocalTime.of(10, 0));   // 9:00 ≤ time < 10:00
byTime.floorKey(LocalTime.of(9, 30));                     // nearest key ≤ 9:30
```

`subMap(from, to)` leaves out the end; to include 10:00, call `subMap(from, true, to, true)`. If you only need to print a sorted list once, a `HashMap` with one sort at the end is enough.

## 3. Find common elements with `retainAll` and `HashSet`

You want the users that appear in two lists of n and m elements. Put one list in a `HashSet` and call `list.retainAll(set)` on the other: each element asks the set once at O(1), O(n + m) in total.

With `set.retainAll(list)`, each element of the set has to search the whole list, which makes O(n × m).

## Follow-up questions

- **What else is `LinkedHashMap` for?** An LRU cache with access-order mode.
- **Does `TreeMap` accept a `null` key?** Not with natural ordering, since keys must be compared.
- **Trap:** Using `LinkedHashMap` to get ascending keys only works when the data happens to arrive in that order. To sort by key you need a `TreeMap`.
