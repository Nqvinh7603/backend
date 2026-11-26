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

A stable sort keeps the relative order of elements with equal keys. It matters when you sort several times by different criteria, or when the original order carries meaning (creation time, the order a user picked). Merge sort, insertion sort and TimSort are stable; quicksort, heap sort and selection sort are not.

## Deep dive

### Example

Orders already sorted by creation time, now sorted by `status`:

| Before | After (stable) | After (unstable, possible) |
|---|---|---|
| (NEW, 09:00) | (DONE, 09:05) | (DONE, 09:10) |
| (DONE, 09:05) | (DONE, 09:10) | (DONE, 09:05) |
| (NEW, 09:07) | (NEW, 09:00) | (NEW, 09:07) |
| (DONE, 09:10) | (NEW, 09:07) | (NEW, 09:00) |

With a stable sort, time order is preserved within each `status` — the "multi-key sort in several passes" technique: sort by the secondary key first, then by the primary key. In modern Java a single `Comparator.comparing(...).thenComparing(...)` is usually cleaner.

### In Java

- `List.sort`, `Collections.sort`, `Arrays.sort(Object[])` and `Stream.sorted` are all **stable** (TimSort), guaranteed by the Javadoc.
- `Arrays.sort(int[])` uses dual-pivot quicksort and is **not stable**, but two equal primitives are indistinguishable, so it doesn't matter.

### Why selection sort isn't stable

It **swaps** the minimum into the front of the unsorted region, which can jump an element over an equal one. Example `[5a, 5b, 3]`: swapping `3` with `5a` gives `[3, 5b, 5a]`. A common implementation bug: comparing `a[j] < a[i]` instead of `a[j] < a[min]`, which gives wrong results. Selection sort is only useful when writes are very expensive, since it does at most n − 1 swaps.

## Tips & follow-ups

- Follow-up: can quicksort be made stable? Yes, by adding the original index as a tiebreaker, costing O(n) extra memory.
- Mention pagination: an unstable order on duplicate keys (e.g. `ORDER BY created_at` with no tiebreaker) makes rows jump between pages; always add a unique key.
- **Common misconception:** stable means "runs reliably, no worst case". Stability is only about the order of equal elements.
