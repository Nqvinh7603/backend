---
title: "How do merge sort and quicksort work, and how do they differ?"
level: junior
access: pro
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
  wrong:
    - "Even without swaps, each partition still compares the pivot with every remaining element, and there are n partitions."
    - "It halves only when the pivot is near the median. Here the pivot is the smallest, leaving one side empty and n−1 on the other."
    - "Any sort must look at every element at least once, so it cannot beat O(n)."
---

## Short answer

Both divide and conquer. Merge sort halves the array and merges, always O(n log n) but with O(n) extra memory. Quicksort splits around a pivot, very fast on average, O(n²) at worst.

```mermaid
flowchart TD
  A["Array of n items"] -->|"Merge sort"| M1["Split in half<br/>sort each half"]
  M1 --> M2["Merge both halves<br/>needs O(n) memory"]
  A -->|"Quicksort"| Q1["Pick pivot, partition<br/>smaller left, larger right"]
  Q1 --> Q2["Recurse both sides<br/>in place"]
```

**3 points to say:**

1. Merge sort is stable, quicksort is not.
2. Quicksort sorts in place.
3. A random pivot helps avoid O(n²).

## 1. How merge sort and quicksort sort an array

Take the array `[5, 2, 8, 1]`. Merge sort sorts the halves into `[2, 5]` and `[1, 8]`. The merge compares the front elements of the two halves, moves the smaller one into a helper array, and repeats until it has `[1, 2, 5, 8]`. That helper array is the O(n) memory.

Quicksort takes 5 as the pivot and moves 2 and 1 to its left, 8 to its right. Then it sorts the two sides, still inside the original array, so the only extra cost is the recursion stack, O(log n) on average.

## 2. Quicksort's O(n²) worst case

Take the first element as pivot on 1,000 ascending values and the pivot is always the smallest, so each round removes just one element. That takes 999 + 998 + … + 1 = 499,500 comparisons, where merge sort needs fewer than 10,000.

A random pivot, or the median of three elements, makes this unlikely. Many duplicates call for three-way partitioning. Introsort switches to heapsort when the recursion goes too deep.

## 3. When you need a stable sort

A list of orders is sorted by date, and now you sort it by customer. A stable sort keeps each customer's orders in date order; quicksort may scramble them. That is why Java uses TimSort, a merge sort variant, for objects. In an `int[]` one 5 is as good as another, so Java uses dual-pivot quicksort there.

## Follow-up questions

- **Is any sort faster than O(n log n)?** Not if it sorts by comparing. Counting sort and radix sort on integers can be.
- **Why is quicksort often faster at the same O(n log n)?** It scans the array sequentially, which suits the CPU cache, and copies nothing to a helper array.
- **Trap:** Calling quicksort always O(n log n) forgets the bad pivot.
