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

A **fail-fast** iterator remembers **how many times the collection was modified** (`modCount`) when created. If the collection is changed **not through that iterator**, `next()` throws **`ConcurrentModificationException`**, even with **just one thread**.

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

## 1. How do you remove while iterating?

Like counting a queue while someone slips out: the counter notices the number changed and stops.

```java
for (String s : list) if (s.isEmpty()) list.remove(s);   // CME
list.removeIf(String::isEmpty);                          // correct
Iterator<String> it = list.iterator();
while (it.hasNext()) if (it.next().isEmpty()) it.remove();   // correct
```

## 2. Fail-fast vs fail-safe?

| Kind | Example | When modified during iteration |
|---|---|---|
| Fail-fast | `ArrayList`, `HashMap` | throws CME |
| Fail-safe | `CopyOnWriteArrayList`, `ConcurrentHashMap` | iterates a snapshot or current data, no throw |

## 3. Does fail-fast protect multithreading?

No. CME is a best-effort check, not a guarantee. Many threads writing need a thread-safe collection.

## Follow-up questions

- **Why does removing the second-to-last element not fail?** `hasNext()` returns `false` at once, so the loop ends before `next()` checks.
- **Does `synchronizedList` fix this?** No, this is not a multithreading bug.
- **Trap:** "CME only happens with many threads." One thread removing in a for-each causes it too.
