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

Reads take no lock. Writes lock just one bucket: an empty bucket is filled with CAS, a non-empty one locks its first node.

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

## 1. Java 8 locks single buckets instead of Java 7's 16 segments

Java 7 split the map into `Segment`s, 16 by default, with one lock each. Two threads writing different keys still waited for each other if both keys fell in the same segment, and at most 16 threads could write at once.

Since Java 8 the lock sits on each bucket. The bigger the table, the more threads can write in parallel.

## 2. `put` uses CAS on an empty bucket and `synchronized` on a filled one

The thread hashes the key to find its bucket, then meets one of three cases:

- Empty bucket: insert with CAS (compare-and-swap, write only if nobody has changed it), no lock.
- The map is resizing: the thread helps move data to the new table before it writes.
- The bucket has nodes: `synchronized` on the first node, then insert.

To count, or to create a missing value, call the built-in methods. `get` followed by `put` is two steps, and another thread can get in between:

```java
map.merge("a", 1, Integer::sum);         // atomic add
map.computeIfAbsent(k, key -> load());   // load() must be short, no network calls
```

## 3. `ConcurrentHashMap` bans `null` so `get` has one meaning

When `get` returns `null`, the key isn't there. If `null` values were allowed you would need `containsKey` to tell the cases apart, and between the two calls another thread may have removed or added that key.

## Follow-up questions

- **Is `size()` exact?** The counter is split into cells like a `LongAdder`, so it is only an estimate while threads are writing.
- **Why is a slow API call inside `computeIfAbsent` dangerous?** It holds the bucket lock, so other threads writing to that bucket wait.
- **Trap:** Switching to `ConcurrentHashMap` and still writing `map.put(k, map.get(k) + 1)`. Each call is thread-safe but the pair isn't, so two threads counting together lose an increment.
