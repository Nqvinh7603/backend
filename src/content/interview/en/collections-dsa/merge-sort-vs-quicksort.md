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

Both are **divide and conquer**. **Merge sort** halves and merges: **always O(n log n), stable**, using **O(n) extra memory**. **Quicksort** splits around a pivot: **fast on average** but **O(n²) in the worst case**.

```mermaid
flowchart TD
  A["Array of n items"] -->|"Merge sort"| M1["Split in half<br/>sort each half"]
  M1 --> M2["Merge both halves<br/>needs O(n) memory"]
  A -->|"Quicksort"| Q1["Pick pivot, partition<br/>smaller left, larger right"]
  Q1 --> Q2["Recurse both sides<br/>in place"]
```

**3 points to say:**

1. Merge sort is stable, quicksort is not.
2. Quicksort sorts in place and reads memory well.
3. A random pivot avoids O(n²).

## 1. How do the two differ?

Like sorting cards: merge sort keeps halving the deck, then combines two sorted piles; quicksort picks one card as a marker, smaller cards go left, larger go right.

| Criterion | Merge sort | Quicksort |
|---|---|---|
| Worst case | O(n log n) | O(n²) |
| Extra memory | O(n) | O(log n) |
| Stable | yes | no |

## 2. When does quicksort hit O(n²)?

When the pivot is always the smallest or largest element, e.g. always taking the first element of an **already sorted** array: each step removes just one element, giving n levels.

## 3. How do you avoid the worst case?

- Pick a random pivot or the median of three.
- Three-way partitioning when there are many duplicates.
- **Introsort**: if recursion gets too deep, switch to heapsort.

## Follow-up questions

- **Is any sort faster than O(n log n)?** Not comparison-based; counting/radix sort on integers can be.
- **Which does Java use?** `int[]` uses dual-pivot quicksort, objects use TimSort (a merge sort variant).
- **Trap:** "Quicksort is always O(n log n)." That's the average; a bad pivot gives O(n²).
