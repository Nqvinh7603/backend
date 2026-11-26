---
title: "How do merge sort and quicksort work, and how do they differ?"
level: junior
access: free
order: 100
tags: [sorting, algorithms]
posts: [thuat-toan-co-ban-phan-2]
related: [stable-sort, java-arrays-sort-timsort, external-sort-large-file]
---

## Short answer

Both are divide and conquer. Merge sort splits in half, sorts both halves, then merges: always O(n log n), stable, but needs O(n) extra memory. Quicksort picks a pivot, partitions smaller elements left and larger right, then recurses: O(n log n) on average, in place, fast in practice thanks to good cache behaviour, but O(n²) worst case and not stable.

## Deep dive

| | Merge sort | Quicksort |
|---|---|---|
| Time | O(n log n) in all cases | avg O(n log n), worst O(n²) |
| Extra memory | O(n) | O(log n) stack |
| Stable | yes | no |
| Main work | during merge | during partition |
| Good for | linked lists, out-of-RAM data, objects | in-memory primitive arrays |

### When quicksort degrades to O(n²)

When the pivot is always the smallest/largest element, each step removes just one element: n + (n−1) + … = O(n²). It happens with a first/last-element pivot on an **already sorted** array, or on arrays with many duplicates under two-way partitioning.

### Avoiding the worst case

- Random pivot or median-of-three.
- Three-way partitioning (less / equal / greater) for duplicate-heavy data.
- Introsort: track recursion depth and switch to heap sort beyond ~2 log n (C++ `std::sort` does this).
- Recurse into the smaller half first and loop on the larger one, keeping the stack at O(log n).

### The lower bound

Comparison sorts need at least Ω(n log n) comparisons (a decision tree with n! leaves has height at least log₂ n!). Counting sort / radix sort get around it by using values as indices instead of comparing: O(n + k), only suitable when the value range k is small, e.g. ages or scores 0–100.

## Tips & follow-ups

- Know what Java uses: dual-pivot quicksort for primitive arrays, TimSort (a merge sort variant) for objects.
- Follow-up: sorting a file larger than RAM? External merge sort.
- **Common misconception:** quicksort is always the fastest. It is fast on average, but with a fixed pivot and user-controlled input it can be attacked into O(n²).
