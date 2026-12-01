---
title: "How would you build an LRU cache with Java Collections?"
level: mid
access: pro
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
---

## Short answer

Quickest: **`LinkedHashMap` with `accessOrder = true`** and an overridden **`removeEldestEntry`** returning `size() > capacity`. Built by hand, it pairs a **`HashMap<K, Node>`** with a **doubly linked list**; for multi-threaded production use **Caffeine**.

```mermaid
flowchart TD
  G["get / put key"] --> H["HashMap finds node<br/>O(1)"]
  H -->|"just used"| F["Move node to list head"]
  F --> C{"size > capacity?"}
  C -->|"Yes"| E["Remove tail node<br/>the LRU entry"]
  C -->|"No"| K["Keep as is"]
```

**3 points to say:**

1. **`LinkedHashMap(accessOrder = true)`** + **`removeEldestEntry`** = LRU in a few lines, `get`/`put` **O(1)**.
2. By hand: **`HashMap`** (O(1) lookup) + **doubly linked list** (O(1) move/remove).
3. Access order **changes structure even on reads**, so it is not thread-safe; in production use **Caffeine**, across instances use **Redis**.

## 1. How do you build it with `LinkedHashMap`?

```java
class LruCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;
    LruCache(int capacity) {
        super(16, 0.75f, true);            // accessOrder = true
        this.capacity = capacity;
    }
    @Override
    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;
    }
}
```

- **`accessOrder = true`**: each `get`/`put` moves the entry to the end; the head is the oldest entry.
- **`removeEldestEntry`**: after every `put`, the map asks this method whether to drop the head.

## 2. What does a hand-written version contain?

- **`map: HashMap<K, Node>`**; the list uses sentinel `head`/`tail` nodes to avoid null checks.
- **`get`**: look up the map → unlink the node → relink it at the front.
- **`put`**: if present, update and move it; otherwise add at the front, and when over capacity remove the node at `tail.prev` and delete it from the map.

## 3. Why not use it directly across threads?

- An access-ordered `LinkedHashMap` **changes its structure even on `get`**, so even concurrent reads corrupt it.
- Wrapping it in `Collections.synchronizedMap` works, but one lock for every operation becomes a bottleneck.

## 4. What should production use?

| Option | When |
|---|---|
| **Caffeine** | in-process cache: Window TinyLFU (better hit rate than plain LRU with hot keys and scans), records accesses in a ring buffer and applies them asynchronously so there's almost no contention, with TTL, weight-based limits, refresh, metrics |
| **Redis** (`maxmemory-policy allkeys-lru`) | several instances need one shared cache, at the cost of a network hop |

## Follow-up questions

- **LRU vs LFU?** LRU suffers from "scans" (one bulk read evicts all hot data); LFU keeps frequently used items but adapts slowly.
- **What to bound besides entry count?** **Memory** (a weight per entry), and always measure the hit rate.
- **Trap:** "Only `put` changes the order." With access order, `get` moves the entry too; that's why it isn't safe for concurrent reads.
