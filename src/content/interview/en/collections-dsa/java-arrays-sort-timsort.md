---
title: "Why does Arrays.sort use different algorithms for int[] and Object[], and how does TimSort work?"
level: mid
access: pro
order: 170
tags: [sorting, jdk, timsort]
posts: [thuat-toan-co-ban-phan-2, bai-tap-de-quy-va-sap-xep, thuat-toan-co-ban]
related: [merge-sort-vs-quicksort, stable-sort, comparator-contract-pitfalls]
---

## Short answer

`Arrays.sort(int[])` uses dual-pivot quicksort: fast, in place, and stability is irrelevant because equal primitives are indistinguishable. `Arrays.sort(Object[])` and `List.sort` use TimSort because objects need a **stable** sort (the Javadoc guarantees it), and TimSort gives O(n log n) worst case while approaching O(n) on partially sorted data — which is very common in practice.

## Deep dive

### TimSort

1. Scan the array for **runs** — already ascending stretches (strictly descending ones are reversed).
2. Runs shorter than `minRun` (32–64) are extended with **binary insertion sort**: on small arrays insertion sort wins thanks to small constants and good cache behaviour, despite being O(n²).
3. Push runs onto a stack and merge them under size invariants so merges stay balanced.
4. **Galloping**: when one run keeps "winning", switch to exponential search and copy whole blocks instead of comparing element by element.

Real data is often nearly sorted: time-ordered logs, a sorted list with a few new items appended. On already sorted data TimSort needs only n − 1 comparisons. Extra memory is at most n/2.

### Dual-pivot quicksort for primitives

Two pivots split the array into three parts, with fewer memory accesses than classic quicksort. Small arrays fall back to insertion sort; JDK 14+ also switches to heap sort when recursion gets too deep, avoiding O(n²).

### parallelSort in a web service

`Arrays.parallelSort` splits the array and sorts on `ForkJoinPool.commonPool()`. It only helps for large arrays (hundreds of thousands of elements and up; below 8192 elements it runs sequentially). In a web service the common pool is shared with parallel streams and default `CompletableFuture` tasks, so one request doing a big sort can grab every core and raise latency for other requests. Usually better: sort sequentially, or push heavy work to the DB (`ORDER BY` on an index) or a batch job.

## Tips & follow-ups

- Explain why insertion sort still lives in standard libraries: small constants, adaptive, stable, in place.
- Follow-up: why does TimSort throw "violates its general contract"? It relies on transitivity while galloping; a broken comparator corrupts its invariants.
- **Common misconception:** `Arrays.sort(Integer[])` uses quicksort like `int[]`. `Integer[]` is an object array, so it uses TimSort and is noticeably slower due to boxing and pointers.
