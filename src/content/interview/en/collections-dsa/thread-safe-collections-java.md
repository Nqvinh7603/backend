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

`HashMap` breaks when several threads write. `Hashtable` and `synchronizedMap` are safe but lock the whole map. `ConcurrentHashMap` locks one bucket at a time, so make it your default.

```mermaid
flowchart TD
  N["Data shared<br/>across threads?"] -->|"No"| H["HashMap"]
  N -->|"Map, with writes"| C["ConcurrentHashMap<br/>compute / merge"]
  N -->|"List, rare writes"| W["CopyOnWriteArrayList"]
  N -->|"Producer–consumer"| B["Bounded<br/>BlockingQueue"]
```

**3 points to say:**

1. Counting and adding up: `merge`, `compute`.
2. `CopyOnWriteArrayList`: many reads, rare writes.
3. Producer–consumer: a bounded `BlockingQueue`.

## 1. Counting with `merge` to avoid a race condition

Post 7 has 41 views and two people open it at the same moment. Both threads read 41 and both write 42, so one view is gone. Switching to `ConcurrentHashMap` while keeping the first line below still loses it:

```java
map.put(k, map.getOrDefault(k, 0) + 1);   // race: lost counts
map.merge(k, 1, Integer::sum);            // correct, atomic
```

Each method is safe, but nobody holds anything between the read and the write. `merge` does both under a single bucket lock.

## 2. Locking the whole map vs one bucket

`Hashtable` has been around since Java 1.0 and every method is `synchronized`. `Collections.synchronizedMap` wraps an existing map and also shares one lock. With either, while one thread reads, all the others wait.

`ConcurrentHashMap` reads without locking and a write locks only the bucket it changes, so keys in different buckets can be written in parallel. Use it for new code. The catch is that it rejects `null` keys and values.

## 3. `CopyOnWriteArrayList` and `BlockingQueue`

`CopyOnWriteArrayList` copies the whole array on every write, and in return readers need no lock. It suits a list of listeners registered at startup, and it's a bad fit for a list that is written all the time.

When one side creates work and the other handles it, use an `ArrayBlockingQueue`, or a `LinkedBlockingQueue` with a capacity passed in. When the queue is full the producer waits in `put`, so memory can't grow forever.

## Follow-up questions

- **What happens when many threads write a `HashMap`?** Lost entries and a wrong `size`. Java 7 could even loop forever during a resize.
- **What does iterating a `synchronizedList` need?** The whole loop inside `synchronized (list)`.
- **Trap:** Swapping in a thread-safe collection and calling it done. Any two calls in a row still race, so look for a combined method such as `merge` or `putIfAbsent`.
