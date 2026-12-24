---
title: "How would you build an LRU cache with Java Collections?"
level: mid
access: pro_only
order: 610
subtopic: design-problems
tags: [cache, lru, linkedhashmap]
posts: [java-collections-ben-trong-jdk]
related: [hash-linked-tree-set-map-choice, hashmap-internals, concurrenthashmap-internals]
quiz:
  question: "You build a fixed-size LRU cache with `LinkedHashMap`. What do you configure?"
  options:
    - "Nothing: a default `LinkedHashMap` already evicts the oldest entry"
    - "Set `initialCapacity` to the size so the map never grows past it"
    - "`accessOrder = true`, `removeEldestEntry` returning `size() > capacity`"
    - "Wrap it in `Collections.synchronizedMap` so it caps its own size"
  answer: 2
  why: "`accessOrder = true` moves a just-read entry to the end, and `removeEldestEntry` drops the least recently used entry when over capacity. `initialCapacity` is only the starting size; the map keeps growing."
  wrong:
    - "By default `removeEldestEntry` returns `false`, so nothing is evicted, and the default order is insertion, not access."
    - "`initialCapacity` is only the starting table size; the map still resizes and takes entries without limit."
    - "`synchronizedMap` only adds locking for thread safety; it does not limit the entry count."
---

## Short answer

An **LRU cache** evicts the **least recently used** entry when full. Quickest way: **`LinkedHashMap` with `accessOrder = true`** and an overridden **`removeEldestEntry`**.

```mermaid
flowchart TD
  G["get / put key"] --> H["HashMap finds node<br/>O(1)"]
  H -->|"just used"| F["Move node to list head"]
  F --> C{"size > capacity?"}
  C -->|"Yes"| E["Remove tail node<br/>the LRU entry"]
  C -->|"No"| K["Keep as is"]
```

**3 points to say:**

1. `get`/`put` are both O(1).
2. Hand-written: `HashMap` + a doubly linked list.
3. Multithreaded production use: Caffeine.

## 1. How do you build it with `LinkedHashMap`?

Like a pile of shirts: the one you just wore goes on top; when the shelf is full, the bottom one, worn longest ago, goes out.

```java
class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int cap;
    Lru(int cap) { super(16, 0.75f, true); this.cap = cap; }   // true = access order
    protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > cap; }
}
```

## 2. What does a hand-written one need?

- **`HashMap<K, Node>`**: find a node by key in O(1).
- **Doubly linked list**: move the used node to the front, remove the last node, both O(1).
- When full, remove the last node and its key from the map.

## 3. Why not use it directly across threads?

With access order, **even `get` changes the structure** (moves a node), so concurrent reads corrupt it. In production use Caffeine (thread-safe, time-based expiry); shared across servers, use Redis.

## Follow-up questions

- **LRU vs LFU?** LRU evicts the least recently used; LFU evicts the least frequently used.
- **Does `initialCapacity` cap the size?** No, it is just the starting size; the map keeps growing.
- **Trap:** "Wrapping it in `synchronizedMap` is enough." Correct but every operation shares one lock, very slow under load.
