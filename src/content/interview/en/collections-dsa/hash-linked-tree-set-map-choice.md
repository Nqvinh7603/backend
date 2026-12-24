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
  question: "You need a map from timestamp to event; events arrive out of time order, and you often ask for all events between 9:00 and 10:00. What do you pick?"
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

**`Hash*`**: **O(1), no order**. **`Linked*`**: like Hash but **keeps insertion order**. **`Tree*`**: **O(log n), sorted by key**, supports range queries.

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

## 1. How do the three differ?

Like three kinds of lockers: `Hash` has coded compartments, super fast but in no order; `Linked` also keeps a log of the order things went in; `Tree` arranges compartments alphabetically.

| Kind | Speed | Order |
|---|---|---|
| `HashMap` | O(1) average | none |
| `LinkedHashMap` | O(1) | insertion (or access) order |
| `TreeMap` | O(log n) | sorted by key |

## 2. When is `TreeMap` better than `HashMap` plus a sort?

When you query ranges often, like "all events from 9 to 10": `TreeMap.subMap(from, to)` costs only O(log n + k), while `HashMap` must scan everything.

```java
TreeMap<LocalTime, Event> byTime = new TreeMap<>();
byTime.subMap(LocalTime.of(9, 0), LocalTime.of(10, 0));   // events 9:00–10:00
byTime.floorKey(LocalTime.of(9, 30));                     // nearest key ≤ 9:30
```

## 3. Fast intersection of two lists?

Put one list in a `HashSet`, then call `list.retainAll(set)` on the other: O(n + m) instead of O(n × m). The reverse, `set.retainAll(list)`, is still O(n × m).

## Follow-up questions

- **What else is `LinkedHashMap` for?** An LRU cache with access-order mode.
- **Does `TreeMap` accept a `null` key?** Not with natural ordering, since keys must be compared.
- **Trap:** "`LinkedHashMap` sorts by key." It only remembers insertion order; it does not sort.
