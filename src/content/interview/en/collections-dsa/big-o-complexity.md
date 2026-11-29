---
title: "What is Big-O, why do we drop constants, and when does Big-O mislead you?"
level: junior
access: free
order: 510
subtopic: algorithms
tags: [big-o, complexity]
posts: [thuat-toan-co-ban, cau-truc-du-lieu]
related: [arraylist-vs-linkedlist, java-arrays-sort-timsort]
---

## Short answer

**Big-O** describes **how fast the cost grows** (time or memory) as the input size n grows, usually as an upper bound on the worst case. We drop constants and lower-order terms because **for large enough n, the growth rate decides**. But for small or medium n, **constants and cache locality** can matter more than Big-O.

## 1. What happens when n doubles?

| Complexity | Time when n × 2 | Example |
|---|---|---|
| O(1) | unchanged | `HashMap.get` on average |
| O(log n) | one more step | binary search, `TreeMap.get` |
| O(n) | × 2 | iterating a list |
| O(n log n) | a bit more than × 2 | merge sort, `List.sort` |
| O(n²) | × 4 | two nested loops |

## 2. Best, average, worst, amortized?

- **Worst case**: the worst input (quicksort with bad pivots is O(n²)).
- **Average case**: the expectation over an input distribution (quicksort O(n log n)).
- **Amortized**: the average cost **over a sequence of operations**, not a probability. `ArrayList.add` occasionally copies in O(n), but over n adds each costs O(1).

## 3. When is Big-O misleading?

- **Constants**: O(n²) insertion sort beats merge sort on arrays under about 32 elements; that's why TimSort uses it for small runs.
- **Cache locality**: scanning a contiguous array is many times faster than chasing `LinkedList` pointers, though both are O(n). A cache miss costs ~100 ns, an L1 read ~1 ns.
- **Hidden costs**: `Integer` boxing, object allocation, GC.

## Summary

- Big-O = how cost grows with n.
- Constants are dropped because for large n the growth rate decides.
- Amortized is a guarantee over a sequence, not luck.
- Small n: constants and caches can beat Big-O; measure before optimizing.

## Follow-up questions

- **When is O(n log n) slower than O(n²)?** Small n, large constants, or an O(n²) algorithm on nearly sorted data.
- **How do you answer precisely?** State time or memory and which case; the senior touch: measure with JMH before optimizing, mention the memory hierarchy.
- **Trap:** "Amortized O(1) is a probabilistic average." It is a guarantee over the whole sequence, independent of luck.
