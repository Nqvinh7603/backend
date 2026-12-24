---
title: "How do HashMap, Hashtable, synchronizedMap, ConcurrentHashMap and CopyOnWriteArrayList differ under concurrency?"
level: mid
access: pro
order: 420
subtopic: concurrent-collections
tags: [collections, concurrency, thread-safety]
posts: [java-collections-list-set-map, java-collections-ben-trong-jdk]
related: [concurrenthashmap-internals, fail-fast-iterator-cme, stack-queue-arraydeque, map-compute-merge-methods]
quiz:
  question: "A view-count map is updated by many threads. Which code is correct?"
  options:
    - "`ConcurrentHashMap` with `map.merge(key, 1, Integer::sum)`"
    - "`HashMap` with `map.put(key, map.get(key) + 1)`, since `put` is atomic"
    - "`ConcurrentHashMap` with `map.put(key, map.getOrDefault(key, 0) + 1)`"
    - "`Collections.synchronizedMap` with `get` then `put`, since each method locks"
  answer: 0
  why: "`merge` on a `ConcurrentHashMap` combines with the old value atomically. A `get` followed by a `put` still races, even when each method on its own is thread-safe."
  wrong:
    - "`HashMap` is not thread-safe and `put` is not atomic; concurrent writes can lose updates or corrupt the map."
    - "Each method is thread-safe, but another thread can slip in between `getOrDefault` and `put`, so counts still get lost."
    - "The lock is released between `get` and `put`, so two threads read the same value and overwrite each other."
---

## Short answer

**`HashMap` is unsafe** with several writing threads. **`synchronizedMap`** is safe but **locks the whole map**. **`ConcurrentHashMap`** locks per bucket: **the default choice**.

```mermaid
flowchart TD
  N["Data shared<br/>across threads?"] -->|"No"| H["HashMap"]
  N -->|"Map, with writes"| C["ConcurrentHashMap<br/>compute / merge"]
  N -->|"List, rare writes"| W["CopyOnWriteArrayList"]
  N -->|"Producer–consumer"| B["Bounded<br/>BlockingQueue"]
```

**3 points to say:**

1. Use `merge`, `compute` for atomic updates.
2. `CopyOnWriteArrayList`: many reads, rare writes.
3. Producer–consumer uses a bounded `BlockingQueue`.

## 1. How do the options differ?

Like a meeting room: `synchronizedMap` locks the whole room, one person at a time; `ConcurrentHashMap` locks each chair, so many work at once.

| Kind | How it's safe | Good when |
|---|---|---|
| `synchronizedMap` | one lock for the map | few threads |
| `ConcurrentHashMap` | lock per bucket | default |
| `CopyOnWriteArrayList` | copies the array on write | many reads, very few writes |
| `ArrayBlockingQueue` | lock + waiting | producer–consumer |

## 2. Where does a race still happen?

Each method is safe, but combining two is not: between `get` and `put` another thread can slip in.

```java
map.put(k, map.get(k) + 1);       // race: lost counts
map.merge(k, 1, Integer::sum);    // correct, atomic
```

## 3. Which queue for producer–consumer?

A **bounded** `ArrayBlockingQueue` or `LinkedBlockingQueue`: when full the producer waits, so memory never grows without limit.

## Follow-up questions

- **What happens to `HashMap` with many writers?** Lost entries, wrong `size`; Java 7 could even loop forever while resizing.
- **Iterating a `synchronizedList`?** Wrap the loop in `synchronized (list)`.
- **Trap:** "A thread-safe collection makes the code using it safe." Combining methods still races.
