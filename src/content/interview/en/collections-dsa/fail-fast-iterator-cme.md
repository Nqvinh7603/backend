---
title: "When does ConcurrentModificationException happen, and how do fail-fast and fail-safe iterators differ?"
level: mid
access: pro
order: 410
subtopic: concurrent-collections
tags: [collections, iterator, concurrency]
posts: [treemap-comparator-va-iterator, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, concurrenthashmap-internals]
quiz:
  question: "A single thread runs `for (String s : list) if (s.isEmpty()) list.remove(s);` on an `ArrayList`. What usually happens, and what is the fix?"
  options:
    - "It works, since there is only one thread, so nothing to fix"
    - "A compile error; you must use an index-based `for` loop"
    - "CME; use `list.removeIf(String::isEmpty)` instead"
    - "A race between steps; wrap it with `Collections.synchronizedList`"
  answer: 2
  why: "`list.remove` changes `modCount` outside the iterator, so `next()` throws CME even with a single thread. `synchronizedList` does not help because this is not a threading bug."
  wrong:
    - "CME does not need two threads: `list.remove` changes the list behind the iterator, so the next `next()` throws."
    - "This code compiles fine; the failure shows only at runtime. The compiler does not check list changes inside a for-each."
    - "With one thread there is no race. A `synchronizedList` throws the same CME."
---

## Short answer

A fail-fast iterator remembers how many times the collection had been modified (`modCount`) when it was created. If anything is added or removed behind its back, `next()` throws `ConcurrentModificationException` (CME), even with a single thread. A fail-safe iterator carries on without throwing.

```mermaid
flowchart TD
  I["Create iterator<br/>remember modCount"] --> L["list.remove(x)<br/>inside for-each"]
  L -->|"modCount grows"| N["next() sees mismatch"]
  N --> E["ConcurrentModificationException"]
  I --> R["it.remove() or removeIf"]
  R -->|"updates both"| K["No error"]
```

**3 points to say:**

1. Removing inside for-each is the most common cause.
2. Use `removeIf` or `iterator.remove()`.
3. Fail-fast does not protect multithreading.

## 1. Removing inside a for-each causes a CME

The log says `ConcurrentModificationException` and points at a harmless-looking for-each. A for-each really runs on an iterator. `list.remove(s)` raises the list's `modCount` while the iterator still holds the old number, so the next `next()` sees the mismatch and throws.

```java
for (String s : list) if (s.isEmpty()) list.remove(s);   // CME
list.removeIf(String::isEmpty);                          // correct
Iterator<String> it = list.iterator();
while (it.hasNext()) if (it.next().isEmpty()) it.remove();   // correct
```

Prefer `removeIf` because it is shorter. Use `it.remove()` when the loop has other work to do with the element.

## 2. `CopyOnWriteArrayList` and `ConcurrentHashMap` don't throw CME

`CopyOnWriteArrayList` iterates over a snapshot taken when the iterator was created, so elements added later don't show up. Every write copies the whole array, which only suits lists that are read a lot and rarely written.

`ConcurrentHashMap` iterates over the live data, so a change made halfway through may or may not be seen. The Java docs call this weakly consistent; "fail-safe" is just the name people use in interviews.

## 3. Fail-fast does not protect multithreaded code

The `modCount` check is best effort. Two threads changing one `ArrayList` may cause a CME, or may quietly lose elements. If several threads write, use a thread-safe collection from the start, and never write code that catches CME to carry on.

## Follow-up questions

- **Why does removing the second-to-last element not fail?** The size drops to exactly the current position, so `hasNext()` returns `false` and the loop ends before `next()` checks. The last element is skipped.
- **Does `synchronizedList` fix this?** No, this is not a multithreading bug.
- **Trap:** The word "Concurrent" sends people looking for a second thread and adding locks, and the error stays. Check the for-each first.
