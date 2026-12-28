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

Big-O tells you how fast cost grows as n gets bigger. Constants are dropped because once n is large enough, the growth rate decides who is faster. For small n the constant can still win.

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

## 1. Twice the data, four times the nested loop

Two nested `for` loops looking for duplicates in 1,000 orders make 1 million comparisons. With 2,000 orders it is 4 million.

| Complexity | When n × 2 | Example |
|---|---|---|
| O(1) | unchanged | `HashMap.get` |
| O(log n) | one more step | binary search |
| O(n) | × 2 | looping a list |
| O(n log n) | a bit over × 2 | `List.sort` |
| O(n²) | × 4 | two nested loops |

Constants matter less and less as n grows. Take one algorithm with 100n steps and another with n² steps: at n = 100 they tie, and at n = 10,000 it is 1 million against 100 million.

## 2. `ArrayList.add` sometimes costs O(n) and is still called O(1)

When the array is full, that `add` has to copy everything into a new one. Each new array is about 1.5 times bigger, though, so copies get rarer as the list grows. The total for n calls to `add` is O(n), which spreads out to O(1) each. That way of counting is called amortized.

Worst case looks at the worst input, like quicksort with a bad pivot becoming O(n²). Average case takes the average over typical inputs.

## 3. Both O(n), yet not equally fast

Walking a contiguous array is much faster than going through the scattered nodes of a `LinkedList`, because the CPU can load the next slots into its cache ahead of time.

On arrays under about 32 elements, O(n²) insertion sort usually beats O(n log n) merge sort.

## Follow-up questions

- **When is O(n log n) slower than O(n²)?** Small n, large constants, or data that is almost sorted.
- **How do you answer precisely?** Say time or memory, which case, and measure with JMH before optimizing.
- **Trap:** Explaining amortized O(1) with probability mixes it up with average case. The total for n calls to `add` is always O(n), however unlucky the data is.
