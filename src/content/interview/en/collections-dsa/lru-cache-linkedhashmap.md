---
title: "How would you build an LRU cache with Java Collections?"
level: senior
access: pro
order: 240
tags: [cache, lru, linkedhashmap]
posts: [java-collections-ben-trong-jdk]
related: [hash-linked-tree-set-map-choice, hashmap-internals, concurrenthashmap-internals]
---

## Short answer

The fastest way: a `LinkedHashMap` with `accessOrder = true` and an overridden `removeEldestEntry` returning `size() > capacity` — O(1) `get`/`put`, and the least recently used entry is evicted automatically. To build it yourself, combine a `HashMap<K, Node>` (O(1) lookup) with a doubly linked list (O(1) move/remove). For multithreaded production use, reach for Caffeine instead of rolling your own.

## Deep dive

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

`accessOrder = true` moves the entry to the tail on every `get`/`put`; the head is the "oldest" entry. After each `put`, `LinkedHashMap` asks `removeEldestEntry` whether to drop the head.

### Building it yourself

- `map: HashMap<K, Node>`; the list has sentinel `head`/`tail` nodes to avoid null checks.
- `get`: look up the map → unlink the node → relink at the front.
- `put`: if present, update and move; otherwise insert at the front and, if over capacity, remove the node at `tail.prev` and delete it from the map.

### Concurrency and production

- An access-ordered `LinkedHashMap` **modifies its structure even on `get`**, so even concurrent reads corrupt it. Wrapping in `Collections.synchronizedMap` works, but a single lock for everything becomes a bottleneck.
- Caffeine uses Window TinyLFU (better hit rate than plain LRU with hot keys and scans), records accesses in ring buffers and applies them asynchronously so there's almost no contention, and supports TTL, weight-based limits, refresh and metrics.
- A cache shared across instances that must stay consistent belongs in Redis (`maxmemory-policy allkeys-lru`), at the cost of a network hop.

## Tips & follow-ups

- Follow-up: LRU vs LFU? LRU is vulnerable to scans (one bulk read evicts all hot data); LFU keeps frequently used items but adapts slowly.
- Talk about bounding by **memory**, not just entry count, and measuring hit rate.
- **Common misconception:** only `put` changes the order. With access order, `get` moves the entry too — which is exactly why it isn't safe for concurrent reads.
