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

A full LRU cache drops the entry that has gone unused the longest. The quickest version is a `LinkedHashMap` with `accessOrder` on and `removeEldestEntry` overridden.

```mermaid
flowchart TD
  G["get / put key"] --> H["HashMap finds node<br/>O(1)"]
  H -->|"just used"| F["Move node to list head"]
  F --> C{"size > capacity?"}
  C -->|"Yes"| E["Remove tail node<br/>the LRU entry"]
  C -->|"No"| K["Keep as is"]
```

**3 points to say:**

1. `get` and `put` are both O(1).
2. By hand: a `HashMap` and a doubly linked list.
3. For multithreaded production code, use Caffeine.

## 1. An LRU cache with `LinkedHashMap`

Create `new Lru<>(3)`, put A, B and C, then call `get(A)`. From least to most recently used, the order is now B, C, A. Put D and the map holds four entries, one over capacity, so B goes.

```java
class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int cap;
    Lru(int cap) { super(16, 0.75f, true); this.cap = cap; }   // true = access order
    protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > cap; }
}
```

Without that `true` the map keeps insertion order, and A would be dropped even though it was just read. And `removeEldestEntry` returns `false` by default, so if you don't override it the map grows forever.

## 2. Building it from a `HashMap` and a linked list

If the interviewer rules out `LinkedHashMap`, you need a `HashMap<K, Node>` to find a node by key, plus a linked list that remembers the order of use. On every read or write, unhook the node and attach it at the front. Over capacity, remove the last node, and remember to remove its key from the map too.

The list has to be doubly linked: to unhook a node from the middle in O(1) you must know the node before it right away.

## 3. Using the LRU cache from several threads

With access order on, every `get` moves a node. Two threads that only read can still break the links. Inside one server use Caffeine, which is thread-safe and supports time-based expiry. If several servers need the same cache, move it to Redis.

## Follow-up questions

- **How is LFU different?** LRU drops the entry unused for the longest time, LFU drops the one used the fewest times.
- **Does `initialCapacity` cap the size?** No, it is only the starting size and the map keeps growing.
- **Trap:** Wrapping it in `Collections.synchronizedMap` stops the corruption, but every read then queues for one lock, which gets slow under load.
