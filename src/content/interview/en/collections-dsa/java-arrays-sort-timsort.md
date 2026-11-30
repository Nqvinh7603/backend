---
title: "Why does Arrays.sort use different algorithms for int[] and Object[], and how does TimSort work?"
level: mid
access: pro
order: 240
subtopic: sorting-comparing
tags: [sorting, jdk, timsort]
posts: [thuat-toan-co-ban-phan-2, bai-tap-de-quy-va-sap-xep, thuat-toan-co-ban]
related: [merge-sort-vs-quicksort, comparator-contract-pitfalls]
---

## Short answer

**`Arrays.sort(int[])` uses dual-pivot quicksort**: fast, in place, and stability doesn't matter because equal primitives are indistinguishable. **`Arrays.sort(Object[])` and `List.sort` use TimSort** because objects need a **stable** sort (the Javadoc guarantees it); TimSort gives **O(n log n) worst case** and **close to O(n) on partially sorted data**, which is very common in practice.

## 1. Why two different algorithms?

| Criterion | `int[]`, `long[]`... | `Object[]`, `List` |
|---|---|---|
| Algorithm | dual-pivot quicksort | TimSort |
| Stable | not needed | required |
| Extra memory | almost none | up to n/2 |
| Worst case | O(n log n) via a heap sort fallback (JDK 14+) | O(n log n) |

Stability matters for objects because two elements "equal" by the comparator are still different objects, and users often sort in several passes by different criteria.

## 2. How does TimSort work?

1. **Find runs**: scan for already ascending stretches (strictly descending ones are reversed).
2. **Extend short runs**: runs shorter than `minRun` (32–64) are extended with **binary insertion sort**; on small arrays insertion sort wins thanks to small constants and good caching, despite being O(n²).
3. **Balanced merging**: push runs on a stack and merge according to size invariants.
4. **Galloping**: when one run keeps "winning", switch to exponential search and copy whole blocks.

Already sorted data needs only **n − 1 comparisons**. Real data is often nearly sorted: time-ordered logs, a sorted list with a few new elements.

## 3. How does dual-pivot quicksort differ from the classic one?

- **Two pivots** split the array into three parts, with fewer memory accesses.
- **Small arrays** switch to insertion sort.
- **JDK 14+** switches to heap sort when recursion gets too deep, avoiding O(n²).

## 4. Should a web service use `Arrays.parallelSort`?

Usually not.
- It sorts on **`ForkJoinPool.commonPool()`**, shared with parallel streams and default `CompletableFuture`s.
- It only helps on large arrays (hundreds of thousands of elements; under 8192 it runs sequentially).
- One request with a big sort can grab every core and raise other requests' latency.

Better: sort sequentially, or push heavy work to the DB (`ORDER BY` with an index) or a batch job.

## Summary

- Primitives: dual-pivot quicksort, no stability needed.
- Objects: TimSort, stable, near O(n) on nearly sorted data.
- TimSort = find runs + insertion sort + merge + galloping.
- `parallelSort` uses the common pool; be careful in web services.

## Follow-up questions

- **Why does the standard library still use insertion sort?** Small constants, adaptive (faster on nearly sorted data), stable, in place.
- **Why does TimSort throw "violates its general contract"?** Galloping relies on transitivity; a broken comparator breaks its invariants.
- **Trap:** "`Arrays.sort(Integer[])` uses quicksort like `int[]`." `Integer[]` is an object array, so it uses TimSort, noticeably slower because of boxing and pointers.
