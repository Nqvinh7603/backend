---
title: "What is Big-O, why do we drop constants, and when does Big-O mislead you?"
level: junior
access: free
order: 510
subtopic: algorithms
tags: [big-o, complexity]
posts: [thuat-toan-co-ban, cau-truc-du-lieu]
related: [arraylist-vs-linkedlist, java-arrays-sort-timsort]
quiz:
  question: "`ArrayList.add()` sometimes has to copy the whole array when it is full. Why do we still call appending O(1)?"
  options:
    - "Because copying a whole array is one CPU instruction, so O(1)"
    - "Because Big-O only counts the best case and ignores resizes"
    - "Because the JVM copies the array on a background thread"
    - "It is amortized O(1): copy cost is spread over all appends"
  answer: 3
  why: "The array grows geometrically, so total copy cost over n appends is O(n), or O(1) per append on average. A single resize on its own is still O(n)."
---

## Short answer

**Big-O** describes **how fast cost grows** as the input size n grows. Constants are dropped because **for large n the growth order dominates**, but for small n, **constants and cache** can matter more.

```mermaid
flowchart TD
  A["Compare two algorithms"] --> N{"Is n large?"}
  N -->|"Yes"| B["Growth order wins<br/>pick lower Big-O"]
  N -->|"Small or medium"| C["Constants, cache<br/>may win"]
  B --> M["Measure with JMH"]
  C --> M
```

**3 points to say:**

1. **Big-O** = how cost (**time or memory**) grows with n; say which case (worst, average).
2. Drop **constants** and lower-order terms because for large enough n the **growth order** decides.
3. **Amortized** is a guarantee over the whole sequence; for small n **constants and cache** can win, so **measure first**.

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

## Follow-up questions

- **When is O(n log n) slower than O(n²)?** Small n, large constants, or an O(n²) algorithm on nearly sorted data.
- **How do you answer precisely?** State time or memory and which case; the senior touch: measure with JMH before optimizing, mention the memory hierarchy.
- **Trap:** "Amortized O(1) is a probabilistic average." It is a guarantee over the whole sequence, independent of luck.
