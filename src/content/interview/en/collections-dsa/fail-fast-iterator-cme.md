---
title: "When does ConcurrentModificationException happen, and how do fail-fast and fail-safe iterators differ?"
level: mid
access: free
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
---

## Short answer

A **fail-fast** iterator records **`modCount`** when created; if the collection is **structurally modified outside that iterator**, the next `next()` sees the mismatch and throws **`ConcurrentModificationException`**. The most common case is **single-threaded**: removing inside a for-each.

```mermaid
flowchart TD
  I["Create iterator<br/>remember modCount"] --> L["list.remove(x)<br/>inside for-each"]
  L -->|"modCount grows"| N["next() sees mismatch"]
  N --> E["ConcurrentModificationException"]
  I --> R["it.remove() or removeIf"]
  R -->|"updates both"| K["No error"]
```

**3 points to say:**

1. **CME** = the collection **changes structure outside the iterator** in use; most often a removal inside a **for-each**, in a single thread.
2. Remove correctly with **`removeIf`** or **`Iterator.remove()`**; to iterate while other threads write, use **`ConcurrentHashMap`/`CopyOnWriteArrayList`**.
3. Fail-fast is only best-effort **bug detection**, **not synchronization**.

## 1. How do you remove elements while iterating?

```java
list.removeIf(o -> o.isCancelled());          // simplest, O(n)

Iterator<Order> it = list.iterator();
while (it.hasNext()) if (it.next().isCancelled()) it.remove();

map.entrySet().removeIf(e -> e.getValue() == 0);
```

## 2. Why doesn't removing the second-to-last element throw?

- For-each calls `hasNext()` before `next()`.
- `ArrayList.hasNext()` only checks `cursor != size`.
- After removing the second-to-last element, the cursor is the old `size - 1` and size dropped by one, so `cursor == size`.
- The loop stops **before** `next()` gets to check `modCount`.

Result: no exception, but **the last element is skipped**. A silent bug.

## 3. Fail-fast vs fail-safe?

| Criterion | Fail-fast | Weakly consistent / snapshot |
|---|---|---|
| Examples | `ArrayList`, `HashMap`, `TreeMap` | `ConcurrentHashMap`, `CopyOnWriteArrayList` |
| Modified while iterating | throws CME (best effort) | doesn't throw |
| Sees new changes | not applicable | CHM: may see them; COW: no (snapshot) |
| Cost | cheap | COW copies the whole array on every write |

## 4. Does fail-fast protect against concurrency?

No. Fail-fast is only a **best-effort** bug detector. Several threads modifying at once may **throw nothing while data is still corrupted**. The fix is a concurrent collection or a lock, not catching CME.

## Follow-up questions

- **Does `entry.setValue` while iterating a `HashMap` throw CME?** No, the structure doesn't change.
- **Does iterating a `CopyOnWriteArrayList` see newly added elements?** No, the iterator walks the snapshot taken at creation.
- **Trap:** "CME only happens with multiple threads." Most cases are one thread modifying a collection while iterating it.
