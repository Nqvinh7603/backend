---
title: "What is Big-O, why do we drop constants, and when does Big-O mislead you?"
level: junior
access: free
order: 10
tags: [big-o, complexity]
posts: [thuat-toan-co-ban, cau-truc-du-lieu]
related: [arraylist-vs-linkedlist, java-arrays-sort-timsort]
---

## Short answer

Big-O describes how cost (time or memory) grows as the input size n grows, usually as an upper bound on the worst case. We drop constants and lower-order terms because for large enough n only the growth rate matters. But for small or medium n, constants and cache locality can matter more than Big-O.

## Deep dive

### When n doubles

| Complexity | Time when n × 2 | Example |
|---|---|---|
| O(1) | unchanged | `HashMap.get` on average |
| O(log n) | + one step | binary search, `TreeMap.get` |
| O(n) | × 2 | iterating a list |
| O(n log n) | slightly more than × 2 | merge sort, `List.sort` |
| O(n²) | × 4 | two nested loops |

### Best, average, worst, amortized

- **Worst case**: the nastiest input (quicksort with bad pivots is O(n²)).
- **Average case**: expectation over an input distribution (quicksort is O(n log n)).
- **Amortized**: average cost over a sequence of operations, not a probability. `ArrayList.add` occasionally copies in O(n), but across n adds each one is O(1).

### When Big-O misleads

- Constants: O(n²) insertion sort beats merge sort on arrays below roughly 32 elements, which is why TimSort uses it for small runs.
- Cache locality: scanning a contiguous array is many times faster than chasing pointers through a `LinkedList`, even though both are O(n). A cache miss costs ~100 ns, an L1 hit ~1 ns.
- Hidden costs: boxing `Integer`, object allocation, GC.

## Tips & follow-ups

- Always say whether you mean time or space, and which case.
- Follow-up: "When is O(n log n) slower than O(n²)?" — small n, large constants, or an O(n²) algorithm on nearly sorted data.
- Senior signal: say "measure with JMH before optimizing" and mention the memory hierarchy.
- **Common misconception:** amortized O(1) means "probabilistic average". It is actually a guarantee over the whole sequence of operations, independent of luck.
