---
title: "What is Big-O, why do we drop constants, and when does Big-O mislead you?"
level: junior
access: pro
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
  wrong:
    - "Copying an n-element array copies every element, O(n), however fast `System.arraycopy` is."
    - "Big-O is not the best case by default. The resizes are counted here, then averaged over all appends."
    - "The copy runs on the very thread that calls `add()`, inside that call."
---

## Short answer

**Big-O** tells **how fast cost grows** as n gets bigger. Constants are dropped because **for large n the growth rate decides**.

```mermaid
flowchart TD
  A["Compare two algorithms"] --> N{"Large n?"}
  N -->|"Yes"| B["Growth rate decides<br/>pick lower Big-O"]
  N -->|"Small or medium"| C["Constants, cache<br/>can win"]
  B --> M["Measure with JMH"]
  C --> M
```

**3 points to say:**

1. Say time or memory, and which case.
2. Amortized: an average over the whole sequence.
3. For small n, constants and cache can win.

## 1. What happens when n doubles?

Like finding a name in a phone book: flipping every page is O(n), opening the middle and halving is O(log n).

| Complexity | When n × 2 | Example |
|---|---|---|
| O(1) | unchanged | `HashMap.get` |
| O(log n) | one more step | binary search |
| O(n) | × 2 | looping a list |
| O(n log n) | a bit over × 2 | `List.sort` |
| O(n²) | × 4 | two nested loops |

## 2. Worst, average, amortized: what's the difference?

- **Worst case**: the worst input (quicksort with a bad pivot becomes O(n²)).
- **Average case**: the average over typical inputs.
- **Amortized**: `ArrayList.add` sometimes copies the whole array in O(n), but spread over n adds each add is O(1).

## 3. When does Big-O mislead?

- **Constants**: insertion sort O(n²) beats merge sort on arrays under ~32 elements.
- **Cache**: walking a contiguous array is much faster than hopping through a `LinkedList`, though both are O(n).

## Follow-up questions

- **When is O(n log n) slower than O(n²)?** Small n, large constants, or data that is almost sorted.
- **How do you answer precisely?** Say time or memory, which case, and measure with JMH before optimizing.
- **Trap:** "Amortized O(1) is an average by probability." It is a guarantee over the whole sequence, not luck.
