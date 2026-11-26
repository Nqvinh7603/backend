---
title: "When does ConcurrentModificationException happen, and how do fail-fast and fail-safe iterators differ?"
level: mid
access: free
order: 150
tags: [collections, iterator, concurrency]
posts: [treemap-comparator-va-iterator, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, concurrenthashmap-internals]
---

## Short answer

A fail-fast iterator (`ArrayList`, `HashMap`) records `modCount` when created; if the collection is structurally modified other than through that iterator, the next `next()` sees the mismatch and throws `ConcurrentModificationException`. The most common case happens in **a single thread**: removing elements inside a for-each loop. "Fail-safe" / weakly consistent iterators (`CopyOnWriteArrayList`, `ConcurrentHashMap`) don't throw, because they iterate over a snapshot or tolerate seeing or missing changes.

## Deep dive

### Removing correctly

```java
list.removeIf(o -> o.isCancelled());          // simplest, O(n)

Iterator<Order> it = list.iterator();
while (it.hasNext()) if (it.next().isCancelled()) it.remove();

map.entrySet().removeIf(e -> e.getValue() == 0);
```

### Why removing the second-to-last element doesn't throw

For-each calls `hasNext()` before `next()`. `ArrayList.hasNext()` only checks `cursor != size`. Remove the second-to-last element: the cursor is at the old `size - 1`, size drops by one, so `cursor == size` and the loop exits **before** `next()` gets to check `modCount`. Result: no exception, but the last element is **silently skipped** — a quiet bug.

### Fail-fast vs fail-safe

| | Fail-fast | Weakly consistent / snapshot |
|---|---|---|
| Examples | `ArrayList`, `HashMap`, `TreeMap` | `ConcurrentHashMap`, `CopyOnWriteArrayList` |
| Modify while iterating | throws CME (best-effort) | doesn't throw |
| Sees new changes? | — | CHM: maybe; COW: no (snapshot) |
| Cost | cheap | COW copies the whole array on every write |

Fail-fast is only a **best-effort** bug detector, not a synchronization mechanism: with multiple threads you may get no exception and still corrupt the data.

## Tips & follow-ups

- Follow-up: does changing a `HashMap` value while iterating (`entry.setValue`) throw CME? No, the structure doesn't change.
- With multiple threads the answer is a concurrent collection or a lock, never catching CME.
- **Common misconception:** CME only happens with multiple threads. Most cases are a single thread modifying a collection while iterating over it.
