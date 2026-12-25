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

`HashMap` is an **array of buckets**: hash the key into an index, chain same-index entries into a list, turn long lists into a tree. `get`/`put` are **O(1)** on average.

```mermaid
flowchart TD
  K["put('cat', 1)"] -->|"hash & (n - 1)"| B["bucket 5"]
  B --> L["list: cat → dog"]
  L -->|"over 8 nodes, table ≥ 64"| T["red-black tree"]
  K -->|"size > 0.75 × capacity"| R["double the table"]
```

**3 points to say:**

1. Index = `hash & (n - 1)`, n is a power of 2.
2. A bucket longer than 8 nodes becomes a tree.
3. Past 0.75 × capacity the table doubles.

## 1. What steps does `put` take?

Like a wall of mailboxes: the recipient's name turns into a box number; two letters for the same box stack inside it.

- Call `hashCode()` and mix the high bits into the low bits.
- Index = `hash & (n - 1)` picks the bucket.
- Empty bucket: place the node. Otherwise walk it: an `equals` key replaces the value, else append.

## 2. When does resizing happen?

Threshold = capacity × 0.75. By default 16 × 0.75 = 12: adding the 13th entry doubles the table to 32 and redistributes the nodes, costing O(n).

```java
new HashMap<>(16);                // resizes at the 13th entry
HashMap.newHashMap(2_000);        // Java 19+: room for 2,000 entries, no resize
```

## 3. What if every key has the same `hashCode`?

They all land in one bucket. Since Java 8 a bucket that grows past 8 nodes (with a table ≥ 64; smaller tables resize instead) becomes a red-black tree, so the worst case is O(log n) instead of O(n).

## Follow-up questions

- **Can two keys with different `hashCode` collide?** Yes, when the index is the same. In a 16-slot table the `Integer` keys `1` and `17` both land in bucket 1.
- **Why is capacity a power of 2?** So `hash & (n - 1)` replaces the slower modulo.
- **Does `HashMap` allow a `null` key?** Yes, one `null` key, stored in bucket 0.
- **Trap:** "The table resizes only when completely full." It resizes past 75%, keeping buckets short.
