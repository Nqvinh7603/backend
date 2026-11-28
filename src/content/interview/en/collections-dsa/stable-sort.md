---
title: "What is a stable sort, and when does it matter?"
level: junior
access: free
order: 90
tags: [sorting, algorithms]
posts: [thuat-toan-co-ban, bai-tap-de-quy-va-sap-xep]
related: [merge-sort-vs-quicksort, java-arrays-sort-timsort, comparable-vs-comparator]
---

## Short answer

A **stable** sort **keeps the relative order of elements with equal keys**. It matters when you **sort in several passes by several criteria**, or when the original order means something (creation time, the order a user picked). **Merge sort, insertion sort and TimSort are stable**; quicksort, heap sort and selection sort are not.

## 1. An easy example?

Orders already sorted by creation time, now sorted by `status`:

| Before | After (stable) | After (unstable, possibly) |
|---|---|---|
| (NEW, 09:00) | (DONE, 09:05) | (DONE, 09:10) |
| (DONE, 09:05) | (DONE, 09:10) | (DONE, 09:05) |
| (NEW, 09:07) | (NEW, 09:00) | (NEW, 09:07) |
| (DONE, 09:10) | (NEW, 09:07) | (NEW, 09:00) |

A stable sort keeps time order within each `status`. That's the **multi-key sort in several passes** technique: secondary key first, primary key last. Modern Java usually does it in one go with `Comparator.comparing(...).thenComparing(...)`.

## 2. Which Java sorts are stable?

- **`List.sort`, `Collections.sort`, `Arrays.sort(Object[])`, `Stream.sorted`**: stable (TimSort), guaranteed by the Javadoc.
- **`Arrays.sort(int[])`**: dual-pivot quicksort, **not stable**; but equal primitives are indistinguishable, so it doesn't matter.

## 3. Why is selection sort unstable?

It **swaps** the minimum with the first position of the unsorted part, which can jump an element over an equal one.

```text
[5a, 5b, 3]  → swap 3 with 5a →  [3, 5b, 5a]   // 5a and 5b swap order
```

- **A common implementation bug**: comparing `a[j] < a[i]` instead of `a[j] < a[min]`, which gives wrong results.
- **Still useful when** writes are very expensive, since it swaps at most n − 1 times.

## Summary

- Stable = equal elements keep their previous order.
- Matters for multi-pass sorts or when the old order is meaningful.
- Stable: merge, insertion, TimSort. Not: quick, heap, selection.
- Object sorts in Java are always stable.

## Follow-up questions

- **Can quicksort be made stable?** Yes, by adding the original index as a tie-breaker, at O(n) extra memory.
- **How does it relate to pagination?** Sorting on duplicate keys (e.g. `ORDER BY created_at` without a tie-breaker) makes rows jump between pages; always add a unique key.
- **Trap:** "Stable means it runs reliably without a worst case." Stable is only about the order of equal elements.
