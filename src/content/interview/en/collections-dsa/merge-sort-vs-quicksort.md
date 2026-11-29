---
title: "How do merge sort and quicksort work, and how do they differ?"
level: junior
access: free
order: 320
subtopic: sorting-comparing
tags: [sorting, algorithms]
posts: [thuat-toan-co-ban-phan-2, thuat-toan-co-ban, bai-tap-de-quy-va-sap-xep]
related: [java-arrays-sort-timsort, external-sort-large-file, comparable-vs-comparator]
---

## Short answer

Both are **divide and conquer**. **Merge sort** splits in half, sorts both halves and merges them: **always O(n log n), stable**, but needs **O(n) extra memory**. **Quicksort** picks a pivot, moves smaller elements left and larger right, then recurses: **O(n log n) on average, in place, fast thanks to good caching**, but **O(n²) worst case and not stable**.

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

## Summary

- Merge sort: always O(n log n), stable, O(n) memory.
- Quicksort: in place, fast on average, O(n²) worst, not stable.
- Avoid the worst case: random pivot, three-way partitioning, introsort.
- Comparison sorts can't beat Ω(n log n); counting/radix sort can.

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
