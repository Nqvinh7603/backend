---
title: "How is ConcurrentHashMap (Java 8+) thread-safe on the inside?"
level: senior
access: pro
order: 220
tags: [concurrency, concurrenthashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [hashmap-internals, thread-safe-collections-java, map-compute-merge-methods]
---

## Short answer

Reads take no lock: table slots are read with volatile reads, so you always see fully published nodes. Writes to an empty bucket use CAS; writes to a non-empty bucket `synchronized` on that bucket's head node, so two threads only block each other when they hit the same bucket. Resizing is shared among threads, and `size` is counted in a distributed, `LongAdder`-style way.

## Deep dive

### Java 7 vs Java 8

Java 7 split the map into `Segment`s (16 by default), each a `ReentrantLock` guarding a small hash table — concurrency was capped by the number of segments. Java 8 dropped segments, uses the same bucket structure as `HashMap` (including treeification) and locks at bucket granularity.

### Key mechanisms

- **put**: compute hash → if the table isn't initialized, initialize it via CAS → empty bucket: `casTabAt` → bucket is a `ForwardingNode` (resize in progress): help transfer → otherwise `synchronized (head)` and insert.
- **Cooperative resize**: the new table is twice the size; threads claim ranges of buckets (`transferIndex`), and moved buckets are marked with a `ForwardingNode` so `get` knows to look in the new table.
- **size**: `baseCount` plus a `CounterCell` array — reducing CAS contention on a single variable; the result is only an estimate during writes.
- **Atomic operations**: `compute`, `computeIfAbsent`, `merge` run inside the bucket lock. The function must be short, do no I/O, and not modify the same map (it may throw `IllegalStateException: Recursive update`).
- **No `null`**: so that `get` returning `null` has exactly one meaning, "no such key"; in a concurrent map you can't atomically `containsKey` then `get` to tell them apart.

### Practical consequences

- Weakly consistent iterators: no CME, may or may not reflect in-flight changes.
- Bulk operations (`forEach`, `reduce`, `search` with a `parallelismThreshold`) run in parallel on the common pool.

## Tips & follow-ups

- Follow-up: why does a `computeIfAbsent` that calls an external API stall the system? Every thread hitting that bucket blocks while it waits on I/O; use a cache like Caffeine with async loading.
- Bonus point: a hot key (one key written constantly) is still a bottleneck — store a `LongAdder` as the value instead of `merge` on a `Long`.
- **Common misconception:** Java 8 `ConcurrentHashMap` still uses segment locks. Segments remain in the code only for serialization compatibility.
