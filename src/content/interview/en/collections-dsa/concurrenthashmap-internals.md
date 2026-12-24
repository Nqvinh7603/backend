---
title: "How is ConcurrentHashMap (Java 8+) thread-safe on the inside?"
level: mid
access: pro
order: 430
subtopic: concurrent-collections
tags: [concurrency, concurrenthashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [hashmap-internals, thread-safe-collections-java, map-compute-merge-methods]
quiz:
  question: "Two threads `put` into a `ConcurrentHashMap` (Java 8+) with keys that land in different buckets. What happens?"
  options:
    - "One thread waits because every `put` locks the whole map"
    - "One thread waits because the map has 16 fixed segments"
    - "Both must wait for the `size()` counter to update before returning"
    - "In parallel: only the bucket head node is locked, or CAS if empty"
  answer: 3
  why: "Since Java 8 a write locks only the bucket's head node (or CASes into an empty bucket), so different buckets do not block each other. Fixed segments were the Java 7 design and are gone."
  wrong:
    - "Locking the whole map is how `Hashtable` or `synchronizedMap` work. `ConcurrentHashMap` locks only the bucket being written."
    - "Segments are the Java 7 design, dropped in Java 8. Locking is now per bucket."
    - "The count is updated with CAS; no shared lock makes a `put` wait."
---

## Short answer

**Reads take no lock**, **writes lock just one bucket**: an empty bucket is filled with **CAS**, a non-empty one **locks its first node**.

```mermaid
flowchart TD
  P["put(k, v)"] --> H["hash → bucket"]
  H --> E{"Bucket empty?"}
  E -->|"Yes"| C["CAS insert node"]
  E -->|"No"| S["synchronized<br/>first node of bucket"]
  G["get(k)"] -->|"volatile read"| R["Read, no lock"]
```

**3 points to say:**

1. Different buckets are written in parallel.
2. `compute`, `merge` are atomic; the function must be short.
3. No `null` allowed, so `get` is never ambiguous.

## 1. How do Java 7 and Java 8 differ?

Like a supermarket: Java 7 has 16 fixed checkouts; Java 8 gives every shelf its own lock, so more people shop at once.

| Criterion | Java 7 | Java 8+ |
|---|---|---|
| Lock unit | 16 fixed `Segment`s | each bucket |
| Parallelism | number of segments | close to number of buckets |

## 2. How does `put` work?

- Empty bucket: insert with **CAS** (compare-and-swap: write only if nobody changed it), no lock.
- Resizing: the thread helps move data first.
- Otherwise: `synchronized` on the first node, then insert.

```java
map.merge("a", 1, Integer::sum);         // atomic add
map.computeIfAbsent(k, key -> load());   // load() must be short, no network calls
```

## 3. Why is `null` not allowed?

So that `get` returning `null` has one meaning: no such key. A concurrent map cannot do `containsKey` and `get` atomically to tell the cases apart.

## Follow-up questions

- **Is `size()` exact?** It is counted in pieces like a `LongAdder`, only an estimate while threads write.
- **Why is a slow API call inside `computeIfAbsent` dangerous?** It holds the bucket lock, so other threads on that bucket wait.
- **Trap:** "`ConcurrentHashMap` locks the whole map on every write." It locks only one bucket.
