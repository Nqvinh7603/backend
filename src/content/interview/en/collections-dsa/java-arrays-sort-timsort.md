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

`int[]` uses dual-pivot quicksort. Objects use TimSort because they need a stable sort: equal elements keep their original order.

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

## 1. A stable sort keeps names in order when you then sort by department

The staff screen is sorted by name and the user clicks the department column. An and Binh both work in IT, so the second comparator calls them equal. A stable sort leaves An ahead of Binh; an unstable one may swap them.

```java
employees.sort(Comparator.comparing(Employee::name));
employees.sort(Comparator.comparing(Employee::dept));   // names still A–Z within each dept
```

In an `int[]`, swapping two 5s leaves the array exactly as it was. Stability buys nothing there, so the JDK uses quicksort, which is fast on primitives and needs little extra memory.

## 2. TimSort takes advantage of stretches already in order

TimSort scans from the left for runs, stretches that are already ascending; a descending stretch gets reversed. Runs that are too short are extended with binary insertion sort, and then the runs are merged.

A sorted array of 1,000 elements is a single run, so TimSort compares 999 neighbouring pairs and stops. Data that is nearly in order also takes close to O(n), and the worst case is O(n log n).

## 3. Avoid `Arrays.parallelSort` in a web service

`parallelSort` splits a large array across the threads of `ForkJoinPool.commonPool()`. The whole JVM shares that pool, parallel streams included, so requests sorting at the same time fight over CPU. It suits a batch job that has a many-core machine to itself.

## Follow-up questions

- **What does `Collections.sort(list)` use?** It calls `list.sort`, which uses TimSort; `ArrayList` sorts its own array, other lists are copied to an array first.
- **Can quicksort hit O(n²)?** Plain quicksort can; the JDK's `Arrays.sort` now falls back to heap sort when recursion gets too deep, so it stays O(n log n).
- **Trap:** Changing `Integer[]` to `int[]` changes the algorithm too, and `int[]` takes no `Comparator`, so you can't sort it in descending order directly.
