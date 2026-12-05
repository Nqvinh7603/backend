---
title: "Recursion, binary search and a few classic algorithms"
description: "Recursion and the JVM call stack, memoization, linear and binary search with their classic bugs, primality, Fibonacci and palindromes, plus recursion exercises with solutions."
date: 2026-11-17
area: dsa
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [recursion, memoization, binary-search, stack-overflow-error, fibonacci, integer-overflow]
---

> **Basic algorithms** series: [1. Big-O and O(n²) sorts](/en/posts/thuat-toan-co-ban) · **2. Recursion and binary search** · [3. Merge sort and quicksort](/en/posts/thuat-toan-co-ban-phan-2)

:::summary
```mermaid
flowchart TD
  S["lo = 0, hi = n"] --> C{"lo < hi?"}
  C -- "no" --> D["return lo: first index with a[i] >= key"]
  C -- "yes" --> M["mid = lo + (hi - lo) / 2"]
  M --> Q{"a[mid] < key?"}
  Q -- "yes" --> L["lo = mid + 1"] --> C
  Q -- "no" --> H["hi = mid"] --> C
```

- Recursion needs a **base case**, and every call must move toward it; miss either and it runs forever.
- Depth `d` costs O(d) stack; Java has no tail-call optimization, so a few tens of thousands of levels overflow.
- Repeated subproblems call for **memoization**: Fibonacci drops from O(2ⁿ) to O(n).
- Binary search is correct when it keeps the **invariant** of the range `[lo, hi)` through every iteration, including empty arrays.
- Three classic bugs: `(low + high) / 2` overflowing, off-by-one, and a loop that doesn't shrink.

**Read on if:** you're about to review a recursive function or binary search an AI wrote, or a service just threw `StackOverflowError` on real data.
:::

::::sheet
### What recursion needs
A **recursive** function calls itself on a smaller input. It needs a **base case** (stop condition) and a **recurrence** that always moves toward it; miss either and it never ends.

```java
static long factorial(int n) {
  if (n == 0) return 1;          // base case
  return n * factorial(n - 1);   // recurrence
}
```

### Recursion and the call stack
Each call costs a **stack frame**, so depth `d` costs O(d) stack. Java has **no tail-call optimization**; a default 1–2 MB stack overflows at a few tens of thousands of levels.

| Depth | In Java |
| --- | --- |
| O(log n): binary search, merge sort | Safe, 10⁹ is only ~30 levels |
| O(n): long linked list, path-shaped DFS | Use a loop or `ArrayDeque` |

### Memoization
When recursion solves **the same subproblem many times**, store each result in a table and return it next time: **trade memory for time**. Fibonacci drops from O(2ⁿ) to O(n).

```mermaid
flowchart TD
  F5["F(5)"] --> F4["F(4)"]
  F5 --> F3a["F(3)"]
  F4 --> F3b["F(3) recomputed"]
  F4 --> F2a["F(2)"]
  F3a --> F2b["F(2) recomputed"]
```

### Binary search
On a **sorted** array: compare with the middle element and drop half each step, **O(log n)**: a million elements take only ~20 comparisons.

```java
int low = 0, high = a.length - 1;
while (low <= high) {
  int mid = (low + high) >>> 1; // no overflow
  if (a[mid] < key) low = mid + 1;
  else if (a[mid] > key) high = mid - 1;
  else return mid;
}
return -(low + 1); // insertion point
```

### Three classic interview problems
The literal translation of the definition is often slow or buggy. Better versions:

- **Primes**: trial-divide up to √n, skip even numbers
- **Fibonacci**: a two-variable loop, O(n), O(1) memory
- **Palindrome**: two pointers, walk to the middle
- Many numbers in a range: the sieve of Eratosthenes

### Remember
- For small arrays, linear search can beat binary search.
- `int` overflows from `13!` and `F(47)`; `long` holds `20!`, `F(92)`.
- Java overflows silently; use `Math.addExact` to get an error.
- Binary search works on any monotonic function.
### Interview points
- Why is deep recursion risky in Java? → No tail calls; overflows at a few tens of thousands of levels.
- Classic binary search bug? → `(low + high) / 2` overflows on huge arrays.
- How to speed up Fibonacci? → Memoization or a loop, O(n).
### Common mistakes
- Catching `StackOverflowError` instead of switching to a loop.
- Recursive palindrome with base case `len == 1` fails on even lengths.
- Recursive calls inside `computeIfAbsent`: `ConcurrentModificationException`.
::::

## 1. The problem

A price-lookup binary search worked for three years, until the price table passed 1.1 billion entries and it threw `ArrayIndexOutOfBoundsException` with a negative index. The same week, a recursive comment-tree walker threw `StackOverflowError` on a thread 100,000 levels deep.

## 2. Key idea

Both algorithms split the problem. The bugs live at the **edges**: does the range shrink, and are the hidden resources (the `int` range, the stack) big enough. Write the invariant before the loop: with half-open `[lo, hi)`, everything before `lo` is less than `key`, everything from `hi` on is ≥ `key`, and `hi - lo` decreases every iteration.

| Bug | Symptom | Root cause |
| --- | --- | --- |
| Overflow in `mid` | negative index on arrays above ~1 billion | `low + high` exceeds `Integer.MAX_VALUE` |
| Off-by-one | missing the last element, reading `a[n]` | mixing `[lo, hi]` with `[lo, hi)` |
| Loop doesn't shrink | hangs with two elements left | `lo = mid` with `mid` rounded down |
| Recursion too deep | `StackOverflowError` | depth grows with input |

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Recursion | O(log n) or small depth: divide and conquer, balanced trees | depth grows with input: linked lists, user-built trees |
| Loop + `ArrayDeque` | depth depends on data | shallow structures where recursion reads better |
| Binary search | sorted data, O(1) random access, monotonic functions | linked lists, unsorted data |

## 3. In Java

```java
// Smallest i with a[i] >= key; returns a.length if none
static int lowerBound(int[] a, int key) {
    int lo = 0, hi = a.length;           // half-open [lo, hi): works for empty arrays
    while (lo < hi) {
        int mid = (lo + hi) >>> 1;       // no overflow even when lo + hi > MAX_VALUE
        if (a[mid] < key) lo = mid + 1;  // a[mid] is definitely before the answer
        else hi = mid;                   // a[mid] may be the answer, keep it
    }
    return lo;
}
// lowerBound([1, 3, 3, 5], 3) = 1; lowerBound([], 7) = 0

int i = Arrays.binarySearch(prices, key);  // not found: -(insertion point) - 1; duplicates: any one of them
```

Other languages: Go has `sort.Search`, Python has `bisect_left`; Python doesn't overflow but still has off-by-ones and a recursion limit (1,000 by default).

::::deep[Call stacks, memoization and classic problems]
- Every recursive call pushes a **stack frame** (parameters, locals, return address). The default stack is about 512 KB–1 MB per thread; a few tens of thousands of levels throw `StackOverflowError`.
- **Memoization**: store subproblem results in an array. Never recurse inside `HashMap.computeIfAbsent`: it throws `ConcurrentModificationException`.
- **Primes**: trial division up to `√n` (`i * i <= n`, with `long` to avoid overflow).
- **Palindromes**: two pointers from both ends, O(n) time and O(1) memory; the recursive `substring` version builds a new string per level, O(n²).
- **Monotonic functions**: binary search answers "smallest x for which the condition holds" (e.g. minimum capacity), not just array lookups.
::::

## 4. Working with AI

**Hand to AI:** edge-case tests, property tests against linear search on 10,000 random arrays, converting a recursive function to an `ArrayDeque` loop.

**Check yourself in AI-written code:**

- [ ] `mid` is `lo + (hi - lo) / 2` or `(lo + hi) >>> 1`.
- [ ] One range convention only: `hi = a.length` with `lo < hi`, `hi = a.length - 1` with `lo <= hi`.
- [ ] Every branch shrinks the range; after the loop, check `lo < a.length` before reading `a[lo]`.
- [ ] With duplicates, it states which position it returns.
- [ ] Recursive functions document their maximum depth; input-driven depth means a loop.

## 5. Exercises

### Exercise 1: Review an AI-written binary search

The AI says "finds the last position ≤ key, O(log n), tested with `[1, 3, 5]`". With `[1, 3]` and `key = 3` it hangs. Find the bugs, name tests that prove them, fix it.

```java
static int lastAtMost(int[] a, int key) {
    int lo = 0, hi = a.length - 1;
    while (lo < hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] <= key) lo = mid;
        else hi = mid - 1;
    }
    return lo;
}
```

::::deep[Solution 1]
- **The loop doesn't shrink**: with `lo = 0, hi = 1`, `mid = 0`, `a[0] <= 3`, so `lo = 0` forever. Fix by rounding up, `mid = (lo + hi + 1) >>> 1`, or switch to half-open: `upperBound(a, key) - 1`.
- **Overflow**: `(lo + hi) / 2` overflows on arrays above ~1 billion elements.
- **Empty arrays and keys smaller than every element**: it returns 0, read as "element 0 ≤ key", which is wrong; it should return -1.
- Tests: `[1, 3]` with key 3 (hangs), `[]` with key 5, `[4, 6]` with key 1, plus a property test against linear search.
::::

### Exercise 2: Choose a structure for tiered pricing

A shipping price table has 2,000 weight tiers (0 g, 500 g, 1,000 g…); you need "the price of the largest tier ≤ the weight", read 5,000 times a second, with the table changing a few times a month. The AI offers: (A) a `HashMap<Integer, Price>` by weight; (B) a sorted array + binary search; (C) `TreeMap.floorEntry`. Pick one and explain.

::::deep[Solution 2]
- **A** can't answer "largest tier ≤ x": a `HashMap` only does exact keys, so you'd have to round the weight to a tier first, which is the very problem.
- **B** and **C** are both O(log n) and correct. Pick **C** if the table changes at runtime (O(log n) inserts and removes, clearer code); pick **B** if the table is nearly fixed and you want the least memory and fewest cache misses: a contiguous array beats a red-black tree at the same Big-O.
- With changes a few times a month: rebuild an immutable array on each change and swap the reference (`volatile`), so reads need no lock.
::::

## Summary

- Recursion: a base case, progress toward it, and a known maximum depth.
- Java doesn't optimize tail calls; input-driven depth means a loop + `ArrayDeque`.
- Repeated subproblems: memoize in an array.
- Binary search: write the `[lo, hi)` invariant first; `mid` must not overflow; every branch shrinks the range.
- Prefer the standard library; if you write your own, property-test it against linear search.

Further reading: [Merge sort, quick sort](/en/posts/thuat-toan-co-ban-phan-2).

## Useful phrases for interviews

- "Since the array is sorted, we can **halve the search space** at every step, which gives us O(log n)."
- "**In terms of space**, the recursion depth is O(n), so for large inputs I'd convert it to a loop."
- "This has **overlapping subproblems**, so memoization takes it from exponential to linear."
- "I'd **watch out for integer overflow** here; the result doesn't fit in a long, so I'd use BigInteger or take it modulo."
- "The **base case** handles the empty range, and each call **strictly shrinks** the input, so it always terminates."
- "I'd **cap the recursion depth** or rewrite it with an explicit stack on the heap."
- "Binary search works on **any monotonic predicate**, not just on sorted arrays."
- "The naive version **recomputes the same subproblems**, which is why it's exponential."
