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
  wrong:
    - "One collision only adds an entry to the same bucket; the table keeps its 16 slots."
    - "It grows earlier, once past 12. And 16 entries may not fill 16 slots, since several keys can share one."
    - "Extending the list only handles collisions. Once entries pass the threshold, the table still doubles."
---

## Short answer

`HashMap` keeps an array of buckets. The key's hash picks the bucket, keys in the same bucket form a list, and a long list turns into a tree. `get` and `put` are O(1) on average.

```mermaid
flowchart TD
  K["put('cat', 1)"] -->|"hash & (n - 1)"| B["bucket 7"]
  B --> L["list: cat → fish"]
  L -->|"over 8 nodes, table ≥ 64"| T["red-black tree"]
  K -->|"size > 0.75 × capacity"| R["double the table"]
```

**3 points to say:**

1. Index = `hash & (n - 1)`, n is a power of 2.
2. A bucket longer than 8 nodes becomes a tree.
3. Past 0.75 × capacity the table doubles.

## 1. Following `put("cat", 1)` through a `HashMap`

`HashMap` calls `hashCode()` on `"cat"`, mixes the high 16 bits into the low ones and takes `hash & 15`, because the table has 16 slots. The result is 7, so the entry goes to bucket 7. If that bucket is empty, the node is placed and that's it.

Then comes `"fish"`, which also works out to 7. Now `HashMap` walks the list in the bucket: a key that `equals` the new one gets its value replaced, and if the walk ends without a match the node is appended.

## 2. The 13th entry doubles the `HashMap` table

A 16-slot table doesn't wait until it is full. Its threshold is 16 × 0.75 = 12, so the 13th entry grows it to 32 slots and redistributes every node, which costs O(n). If you know the size, say so up front:

```java
new HashMap<>(16);                // resizes at the 13th entry
HashMap.newHashMap(2_000);        // Java 19+: room for 2,000 entries, no resize
```

## 3. When every key has the same `hashCode`

They all pile into one bucket and `get` has to check node after node. Since Java 8 a bucket that grows past 8 nodes becomes a red-black tree, so the worst case is O(log n) rather than O(n). With fewer than 64 slots it doubles the table first and leaves the tree for later.

## Follow-up questions

- **Can two keys with different `hashCode` collide?** Yes, when the index is the same. In a 16-slot table the `Integer` keys `1` and `17` both land in bucket 1.
- **Why is capacity a power of 2?** So `hash & (n - 1)` replaces the slower modulo.
- **Does `HashMap` allow a `null` key?** Yes, one `null` key, stored in bucket 0.
- **Trap:** Saying "it resizes when the table is full" costs you points. It resizes past 75%, so that every bucket stays short.
