---
title: "How does HashMap work internally in Java 8+?"
level: mid
access: free
order: 310
subtopic: hashmap-inside
tags: [collections, hashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [equals-hashcode-contract, concurrenthashmap-internals, mutable-key-hashmap-treeset]
quiz:
  question: "`new HashMap<>()` has a default capacity of 16 and load factor 0.75. When is the table resized?"
  options:
    - "On the first collision between two different keys"
    - "At 16 entries, when every slot of the table is full"
    - "When entries exceed 12, i.e. on the 13th entry"
    - "Never; collisions just extend the bucket list"
  answer: 2
  why: "The threshold is 0.75 × 16 = 12; adding the 13th entry doubles the table to 32. The table does not wait until it is full, so buckets stay short."
---

## Short answer

`HashMap` is **an array of buckets**: the key is hashed to an index, keys sharing an index form a list, and a long list becomes a tree. `get`/`put` are **O(1)** on average.

```mermaid
flowchart TD
  K["put('cat', 1)"] -->|"hash & (n - 1)"| B["bucket 5"]
  B --> L["list: cat → dog"]
  L -->|"≥ 8 nodes, table ≥ 64"| T["red-black tree"]
  K -->|"size > 0.75 × capacity"| R["double the table"]
```

**3 points to say:**

1. **Index = `hash & (n - 1)`**, where n is always a power of 2 (16 by default).
2. **Collisions** form a list; a bucket with **≥ 8 nodes and a table ≥ 64** becomes a **red-black tree**.
3. Past **0.75 × capacity** the table **doubles** (a resize costs O(n)).

## 1. What steps does `put` go through?

1. **Mix the hash**: `hash = h ^ (h >>> 16)`, folding the high 16 bits down because the index uses only a few low bits.
2. **Compute the index**: `hash & (n - 1)`, equivalent to `hash % n` but faster, valid only when n is a power of 2.
3. **Place it in the bucket**: empty means place the node; otherwise walk it comparing `hash` first, then `==`/`equals`; a matching key overwrites the value.
4. **Treeify**: a bucket with ≥ 8 nodes becomes a tree (if the table is < 64, resize instead); shrinking to ≤ 6 turns it back into a list.
5. **Resize**: if `++size > threshold`, double the table.

## 2. How does a resize work?

- The table **doubles**.
- Since n is a power of 2, each node **stays at its index** or **moves to `index + oldCap`**, decided by a single bit; no rehashing needed.
- A resize is **O(n)**: if you know the size, create it with `HashMap.newHashMap(expected)` (Java 19+) or `new HashMap<>((int) (expected / 0.75f) + 1)`.

## 3. What if every key has the same `hashCode`?

They all go into **one bucket**.

| Version | The bucket becomes | Per operation |
|---|---|---|
| Before Java 8 | a linked list | O(n), once used for DoS attacks ("hash flooding") via HTTP parameters |
| Java 8+ | a red-black tree | O(log n) when hashes differ or keys are `Comparable` (the tree uses `compareTo`); identical hashes with non-`Comparable` keys can still make lookups O(n) |

## 4. What else should you remember?

- **`null` key**: one is allowed (always in bucket 0); `null` values, many.
- **Not thread-safe**: concurrent writes lose data; on Java 7 a resize could even create an infinite loop.
- **No iteration order guarantee**.

## Follow-up questions

- **Why a 0.75 load factor?** A balance between memory and collision chain length; with a good hash, the chance of a bucket holding 8 nodes is about 6 × 10⁻⁸ (a Poisson estimate noted in the JDK source).
- **What does your own key class need?** Override both `equals` and `hashCode` over the same fields, and never change those fields after `put`.
- **Why treeify at 8 but untreeify at 6?** The hysteresis avoids flipping back and forth.
- **Trap:** "`HashMap` is always O(1)." That's the average with a good hash; a bad `hashCode` pushes it to O(log n), or O(n) if keys aren't `Comparable`, plus resize costs.
