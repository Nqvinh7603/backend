---
title: "How does HashMap work internally in Java 8+?"
level: mid
access: free
order: 130
tags: [collections, hashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [equals-hashcode-contract, concurrenthashmap-internals, mutable-key-hashmap-treeset]
---

## Short answer

`HashMap` is an array of buckets whose size is a power of two (16 by default). The key's hash is mixed and `hash & (n - 1)` gives the index; keys sharing a bucket form a linked list, which becomes a red-black tree once it reaches 8 nodes (and the table has at least 64 buckets). When size exceeds `capacity × 0.75`, the table doubles and entries are redistributed. `get`/`put` are O(1) on average, O(log n) worst case thanks to treeification.

## Deep dive

### The path of a put

1. `hash = h ^ (h >>> 16)`: folds the high 16 bits into the low ones, because the index only uses a few low bits.
2. `index = hash & (n - 1)`: equivalent to `hash % n` but faster, valid only when n is a power of two.
3. Empty bucket: place the node. Otherwise walk it, comparing `hash` first, then `==` / `equals`; on a matching key, overwrite the value.
4. Bucket with ≥ 8 nodes: treeify (if the table is below 64, resize instead). Shrinking to ≤ 6 turns it back into a list.
5. `++size > threshold`: resize.

### Resize

The table doubles. Because n is a power of two, each node either stays at its index or moves to `index + oldCap`, decided by a single bit — no rehashing needed. Resizing is O(n), so if you know the size, create `new HashMap<>(expected / 0.75 + 1)` or `HashMap.newHashMap(expected)` (Java 19+).

### When every key has the same hashCode

Everything lands in one bucket. Before Java 8 that was a list, O(n) per operation — once a DoS vector ("hash flooding") through HTTP parameters. Since Java 8 the bucket becomes a tree, O(log n), and if keys are `Comparable` the tree uses `compareTo` to order them more efficiently.

### Other traits

- Allows one `null` key (always in bucket 0) and many `null` values.
- Not thread-safe; no guaranteed iteration order.

## Tips & follow-ups

- Follow-up: why a 0.75 load factor? A balance between memory and collision chain length; with a good hash, the probability of 8 nodes in one bucket is about 10⁻⁸.
- Follow-up: why treeify at 8 but untreeify at 6? The gap prevents flapping back and forth.
- Senior angle: mention that concurrent writes to a `HashMap` lose data, and in Java 7 a resize could even create an infinite loop.
- **Common misconception:** `HashMap` is always O(1). That's the average with a good hash; a poor `hashCode` pushes it to O(log n), plus resize costs.
