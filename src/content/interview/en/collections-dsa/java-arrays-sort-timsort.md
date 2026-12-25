---
title: "Why does Arrays.sort use different algorithms for int[] and Object[], and how does TimSort work?"
level: mid
access: pro
order: 240
subtopic: sorting-comparing
tier: extended
tags: [sorting, jdk, timsort]
posts: [thuat-toan-co-ban-phan-2, bai-tap-de-quy-va-sap-xep, thuat-toan-co-ban]
related: [merge-sort-vs-quicksort, comparator-contract-pitfalls]
quiz:
  question: "Why does `Arrays.sort(int[])` use dual-pivot quicksort while `Arrays.sort(Object[])` uses TimSort?"
  options:
    - "Objects need a stable sort; two equal `int`s are indistinguishable"
    - "Quicksort cannot sort objects because they lack `compareTo`"
    - "TimSort only works on objects because it needs recursion"
    - "`int` arrays are always small, so O(n log n) worst case is not needed"
  answer: 0
  why: "Two objects equal by the comparator can still differ, so keeping their original order (stability) matters; for `int` it does not. TimSort is stable, quicksort is not."
  wrong:
    - "Quicksort can sort objects given a `Comparable` or `Comparator`. It is avoided because it is not stable."
    - "TimSort works on anything comparable, `int` included. With `int`, stability simply buys nothing."
    - "An `int` array can hold hundreds of millions of elements. The reason is speed and no need for stability, not size."
---

## Short answer

**Primitives** (`int[]`) use **dual-pivot quicksort** because a stable sort isn't needed. **Objects** use **TimSort** because they need **stability**: equal elements keep their original order.

```mermaid
flowchart TD
  S["Arrays.sort / List.sort"] --> T{"Element type?"}
  T -->|"int[], long[]..."| Q["Dual-pivot quicksort<br/>in place"]
  T -->|"Object[], List"| R["TimSort: find runs"]
  R --> I["Short runs: binary<br/>insertion sort"]
  I --> M["Balanced merge<br/>+ galloping"]
```

**3 points to say:**

1. Two equal `int`s are indistinguishable.
2. TimSort is O(n log n), near O(n) on almost-sorted data.
3. `parallelSort` uses the common pool; careful in web services.

## 1. Why does stability matter for objects?

Like a staff list already sorted by name, now sorted by department: a stable sort keeps names in order within each department.

```java
employees.sort(Comparator.comparing(Employee::name));
employees.sort(Comparator.comparing(Employee::dept));   // names still A–Z within each dept
```

With `int`, two 5s are identical, so swapping them is invisible and quicksort is faster.

## 2. How does TimSort work?

- Find **runs** (already sorted stretches) in the data.
- Extend short runs with **insertion sort**.
- **Merge** the runs; almost-sorted data needs roughly one pass, O(n).

## 3. Should you `parallelSort` in a web service?

Usually not: it shares `ForkJoinPool.commonPool()` with other parallel streams, so concurrent requests fight over CPU.

## Follow-up questions

- **What does `Collections.sort(list)` use?** It calls `list.sort`, which uses TimSort; `ArrayList` sorts its own array, other lists are copied to an array first.
- **Can quicksort hit O(n²)?** Plain quicksort can; the JDK's `Arrays.sort` now falls back to heap sort when recursion gets too deep, so it stays O(n log n).
- **Trap:** "Java uses the same algorithm for every array." Primitives and objects use two different algorithms.
