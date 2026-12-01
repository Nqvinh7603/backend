---
title: "How do merge sort and quicksort work, and how do they differ?"
level: junior
access: free
order: 220
subtopic: sorting-comparing
tags: [sorting, algorithms]
posts: [thuat-toan-co-ban-phan-2, thuat-toan-co-ban, bai-tap-de-quy-va-sap-xep]
related: [java-arrays-sort-timsort, external-sort-large-file, comparable-vs-comparator]
quiz:
  question: "Quicksort always picks the first element as pivot and runs on an already sorted array. What is the complexity?"
  options:
    - "O(n²), because each partition removes only one element"
    - "O(n), because a sorted array needs no swaps"
    - "O(n log n), because quicksort always halves the array"
    - "O(log n), because each half is checked only once"
  answer: 0
  why: "The pivot is always the smallest element, so one side is empty and the other has n−1, giving n levels of partitioning. Halving only happens when the pivot is near the median; avoid this with a random pivot or introsort."
---

## Short answer

Both are **divide and conquer**. **Merge sort** splits in half then merges: **always O(n log n), stable**, needs **O(n) extra memory**. **Quicksort** partitions around a pivot: **in place, fast on average**, but **O(n²) worst case and not stable**.

```mermaid
flowchart TD
  A["Array of n items"] -->|"Merge sort"| M1["Split in half<br/>sort each half"]
  M1 --> M2["Merge both halves<br/>needs O(n) memory"]
  A -->|"Quicksort"| Q1["Pick pivot, partition<br/>smaller left, larger right"]
  Q1 --> Q2["Recurse both sides<br/>in place"]
```

**3 points to say:**

1. **Merge sort**: always **O(n log n)**, **stable**, **O(n)** extra memory; the real work happens while merging.
2. **Quicksort**: **in place**, fast on average thanks to good cache use, worst **O(n²)**; avoid it with a random pivot, three-way partitioning, **introsort**.
3. Comparison sorts can't beat **Ω(n log n)**; **counting/radix sort** can.

## 1. How do they differ?

| Criterion | Merge sort | Quicksort |
|---|---|---|
| Time | O(n log n) in every case | average O(n log n), worst O(n²) |
| Extra memory | O(n) | O(log n) stack |
| Stable | yes | no |
| Main work | during merging | during partitioning |
| Good for | linked lists, data beyond RAM, objects | primitive arrays in RAM |

## 2. When does quicksort fall to O(n²)?

When the pivot is always the smallest/largest element, each step removes just one: n + (n−1) + … = O(n²).

- First/last element as pivot on an **already sorted** array.
- **Many duplicates** with two-way partitioning.

## 3. How do you avoid the worst case?

- **A random pivot** or median-of-three.
- **Three-way partitioning** (less / equal / greater) for duplicate-heavy data.
- **Introsort**: when recursion exceeds ~2 log n, switch to heap sort (as C++ `std::sort` does).
- **Recurse into the smaller half first** and loop over the larger, keeping the stack O(log n).

## 4. Can any sort beat O(n log n)?

- **Comparison-based** sorting needs at least **Ω(n log n)** comparisons: the decision tree has n! leaves, so its height is at least log₂ n!.
- **Counting sort / radix sort** get around it by using values as indexes instead of comparing: O(n + k), only when the value range k is small (ages, scores 0–100).

## Follow-up questions

- **What does Java use?** Dual-pivot quicksort for primitive arrays, TimSort (a merge sort variant) for objects.
- **Sorting a file bigger than RAM?** External merge sort.
- **What is a stable sort and when does it matter?** Elements with equal keys keep their original order; it matters when sorting in several passes by different keys, or when the original order means something (creation time).
- **Trap:** "Quicksort is always fastest." It is on average, but with user-controlled input and a fixed pivot it can be attacked into O(n²).

::::deep[Stable sorting: an example, and which Java sorts are stable]
Orders already sorted by creation time, now sorted again by `status`:

| Before | After (stable) | After (unstable, possible) |
|---|---|---|
| (NEW, 09:00) | (DONE, 09:05) | (DONE, 09:10) |
| (DONE, 09:05) | (DONE, 09:10) | (DONE, 09:05) |
| (NEW, 09:07) | (NEW, 09:00) | (NEW, 09:07) |
| (DONE, 09:10) | (NEW, 09:07) | (NEW, 09:00) |

- **Stable**: merge, insertion, TimSort. **Not stable**: quick, heap, selection (selection swaps `[5a, 5b, 3]` into `[3, 5b, 5a]`).
- `List.sort`, `Collections.sort`, `Arrays.sort(Object[])` and `Stream.sorted` are stable (the Javadoc guarantees it); `Arrays.sort(int[])` is not, but two equal primitives are indistinguishable so it doesn't matter.
- Multi-key sorting in several passes: secondary key first, primary key last; modern Java does it in one go with `Comparator.comparing(...).thenComparing(...)`.
- Quicksort can be made stable by adding the original index as a tiebreaker, at O(n) extra memory.
- Trap: "stable" does not mean free of worst cases; it only describes the order of equal elements.
::::
