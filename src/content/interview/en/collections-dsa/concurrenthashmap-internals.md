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
---

## Short answer

**Reads take no lock**, **writes lock per bucket**: an empty bucket gets a **CAS** insert, a non-empty one is **`synchronized` on its first node**. Two threads block each other only when they hit the same bucket.

```mermaid
flowchart TD
  P["put(k, v)"] --> H["hash → bucket"]
  H --> E{"Bucket empty?"}
  E -->|"Yes"| C["CAS insert node"]
  E -->|"No"| S["synchronized<br/>on first node"]
  G["get(k)"] -->|"volatile read"| R["Read, no lock"]
```

**3 points to say:**

1. **Reads**: volatile read, no lock; **writes**: **CAS** for an empty bucket, **`synchronized` on the first node** for a non-empty one.
2. **Resize** is shared by several threads; **`size`** is counted in a spread-out **`LongAdder`** style, only an estimate during writes.
3. **`compute`/`merge`** are atomic but the function passed in must be **short**; **`null` is banned** so `get` is never ambiguous.

## 1. How do Java 7 and Java 8 differ?

| Criterion | Java 7 | Java 8+ |
|---|---|---|
| Lock unit | `Segment` (16 by default), each a `ReentrantLock` | Each bucket |
| Maximum concurrency | Number of segments | Close to number of buckets |
| Structure | Each segment is a small hash table | Same as `HashMap`, treeify included |

In Java 8, segments only remain in the code for serialization compatibility.

## 2. Why does `get` need no lock?

Table elements are read with a **volatile read**. A node is fully published before it is linked into the table, so a reader always sees a complete node, never a half-built object.

## 3. How does `put` work?

1. Compute the hash. If there is no table yet, initialize it with **CAS**.
2. Empty bucket: insert with CAS (`casTabAt`), no lock.
3. Bucket being moved to the new table (`ForwardingNode`): **help with the resize** first.
4. Otherwise: `synchronized (head node)`, then insert into the list or tree.

```java
map.put("a", 1);                       // empty bucket: CAS
map.merge("a", 1, Integer::sum);       // atomic, runs under the bucket lock
map.computeIfAbsent(k, key -> load()); // load() must be short, no I/O
```

## 4. Why is `null` not allowed?

So that `get` returning `null` has **one meaning**: the key is absent. In a concurrent map you cannot call `containsKey` and then `get` atomically to tell "absent" from "present with a null value".

## Follow-up questions

- **Why can `computeIfAbsent` calling an external API choke the whole system?** Every thread that hits that bucket blocks while it waits on I/O. Use a cache like Caffeine with async loading.
- **What about a key that is written constantly?** A hot key is still a bottleneck; use a `LongAdder` as the value instead of `merge` on a `Long`.
- **Is `size()` exact?** It is only an estimate while writes are in progress.
- **Trap:** "Java 8 still uses segment locks." No, locking went down to each bucket.

::::deep[Inside: cooperative resize, the size counter, iterators and bulk operations]
- **Cooperative resize**: the new table is twice as large. Threads split ranges of buckets via `transferIndex`. A finished bucket is marked with a `ForwardingNode`, so `get` knows to look in the new table.
- **size**: `baseCount` plus a `CounterCell` array. Under contention a thread adds to its own cell instead of retrying CAS on one variable, just like `LongAdder`.
- **The function in `compute`/`computeIfAbsent`/`merge`**: runs while holding the bucket lock. No I/O, no modifying the same map: a recursive update can throw `IllegalStateException: Recursive update`.
- **Weakly consistent iterators**: never throw `ConcurrentModificationException`, and may or may not see changes in progress.
- **Bulk operations** (`forEach`, `reduce`, `search` with `parallelismThreshold`): run in parallel on the common pool.
::::
