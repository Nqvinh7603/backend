---
title: "Recursion, binary search and a few classic algorithms"
description: "The binary search in the JDK carried a bug for about nine years. This post rewrites that function so you can trust it, shows where it usually goes wrong, and says when recursion in Java should become a loop."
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
Binary search rarely fails on the idea; it fails at the edges. Before writing the loop, say what is always true about the range `[lo, hi)` and make sure every iteration makes it shorter. Recursion has an edge too, which is its depth: a few dozen levels are fine, but if user data decides the depth, use a loop.
:::

::::sheet
### The base case of a recursive method
A recursive method calls itself on a smaller input. It needs a **base case** to stop, and every call must move closer to it.

```java
static long factorial(int n) {
  if (n == 0) return 1;          // base case
  return n * factorial(n - 1);   // recurrence
}
```

### Recursion depth and the call stack
Each unfinished call takes one **stack frame**. Java doesn't optimize tail calls, and a default 1–2 MB stack usually overflows at a few tens of thousands of levels.

| Depth | In Java |
| --- | --- |
| O(log n), e.g. binary search, merge sort | Safe, 10⁹ elements are only ~30 levels |
| O(n), e.g. long linked list, DFS on a skewed tree | Use a loop or `ArrayDeque` |

### Memoization for Fibonacci
When recursion solves the same subproblem many times, **memoization** stores each result and returns it the next time. It uses more memory but takes Fibonacci from O(2ⁿ) to O(n).

```mermaid
flowchart TD
  F5["F(5)"] --> F4["F(4)"]
  F5 --> F3a["F(3)"]
  F4 --> F3b["F(3) recomputed"]
  F4 --> F2a["F(2)"]
  F3a --> F2b["F(2) recomputed"]
```

### Binary search on a sorted array
Each step compares with the middle element and drops half of the range, so the complexity is **O(log n)**. A million elements take only about 20 steps.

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

### Primes, Fibonacci and palindromes
Code written straight from the definition is often slow, so use these versions.

- Test a prime by dividing up to √n, skipping even numbers
- Compute Fibonacci with a two-variable loop, O(n), O(1) memory
- Check a palindrome with two pointers moving to the middle
- Find all primes in a range with the sieve of Eratosthenes

### Remember
- For small arrays, linear search can beat binary search.
- `int` overflows from `13!` and `F(47)`, `long` holds up to `20!` and `F(92)`.
- Java doesn't report overflow, but `Math.addExact` throws an exception.
- Binary search works on any monotonic condition.
### Interview points
- Why is deep recursion risky in Java? → A few tens of thousands of levels overflow the stack.
- What is the famous binary search bug? → `(low + high) / 2` overflows on huge arrays.
- How do you speed up Fibonacci? → Use memoization or a loop to get O(n).
### Common mistakes
- Catching `StackOverflowError` instead of switching to a loop.
- A recursive palindrome with only the base case `len == 1` fails on even lengths.
- Recursive calls inside `HashMap.computeIfAbsent` throw `ConcurrentModificationException`.
::::

In 2006 Joshua Bloch, who wrote the binary search in the JDK, explained that it had a bug. The bug had existed for about nine years before it broke someone's program. The faulty line looked like this: `int mid = (low + high) / 2`.

With small arrays nothing happens. From about a billion elements (2³⁰), `low + high` can exceed `Integer.MAX_VALUE`, the sum overflows to a negative number, `mid` is negative too, and Java throws an `ArrayIndexOutOfBoundsException`. [His article](https://research.google/blog/extra-extra-read-all-about-it-nearly-all-binary-searches-and-mergesorts-are-broken/) is worth reading for another reason: it is a ten-line function that everyone believes they can write, and very good people still got it wrong. Few of us will ever meet an array of a billion elements. The other bugs in the same function are common.

## Write lowerBound from the invariant of the range [lo, hi)

What you need most often is the first position whose value is `key` or more. Before typing `while`, I write one sentence on paper: everything before `lo` is smaller than `key`, and everything from `hi` on is greater than or equal to `key`. That sentence is called an invariant. When you know nothing about the array yet, `lo = 0` and `hi = a.length`, and the sentence is already true because both sides are empty.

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

The invariant tells you why each branch is written this way. If `a[mid]` is smaller than `key`, it belongs to the front part, so `lo` jumps past it. Otherwise it may be the answer itself, so `hi` stops right there. When `lo` meets `hi`, no unknown elements are left.

```mermaid
flowchart TD
  S["lo = 0, hi = n"] --> C{"lo < hi?"}
  C -- "no" --> D["return lo: first index with a[i] >= key"]
  C -- "yes" --> M["mid = lo + (hi - lo) / 2"]
  M --> Q{"a[mid] < key?"}
  Q -- "yes" --> L["lo = mid + 1"] --> C
  Q -- "no" --> H["hi = mid"] --> C
```

`>>> 1` halves the sum while treating it as unsigned, so the 2006 bug can't happen. `lo + (hi - lo) / 2` works as well.

## Boundary errors, infinite loops and duplicates in binary search

The mistake I see most in reviews is mixing two ways of writing the range. If you start with `hi = a.length`, the condition is `lo < hi`. If you start with `hi = a.length - 1`, it has to be `lo <= hi`. Mix them and you miss the last element or read past the array.

The second one is a range that stops shrinking. With two elements left, `mid` rounds down onto `lo`, and then the code sets `lo = mid`: the loop runs forever, and what you see in production is one thread using a whole CPU core. Exercise 1 has exactly this bug.

The third is duplicate values. `Arrays.binarySearch` returns a matching position and doesn't promise which one. If you need the first, write it yourself as above and say so in the method name.

The quickest check is to run your function and a plain front-to-back `for` loop on 10,000 random arrays, including empty ones and ones where every number is the same, and compare the results.

## Binary search over a range of values instead of an array

Binary search works for any problem where the answer changes from "not enough" to "enough" exactly once. Say you need the smallest load a truck must carry per trip to deliver everything in 5 days. A small load is too slow, at some point it becomes enough, and anything bigger is still enough. Take the range of possible loads, try the middle, throw away half. From 1 to 1 billion takes about 30 tries.

## Recursion that is too deep causes StackOverflowError

Binary search written recursively is fine, because it is only about 30 levels deep. Every unfinished call takes some space on the thread's stack, and Java doesn't optimize a recursive call at the end of a method (a tail call). With the default stack, a few tens of thousands of levels give a `StackOverflowError`.

So when you meet a recursive function, check whether the algorithm or the data decides its depth. If each step halves the input, the algorithm decides, and you can keep the recursion. If it walks along a list, or follows a comment tree that users build, the data decides, and you may meet data that is 100,000 levels deep. In that case, turn it into a loop with an `ArrayDeque`; [the recursion exercises](https://steelreed.com/en/posts/bai-tap-de-quy-va-sap-xep/) show how. Don't catch `StackOverflowError` and carry on, because you can't tell where the function stopped halfway.

## Exercises

### Exercise 1: Fix the infinite loop in `lastAtMost`

The AI says "finds the last position with a value ≤ key, O(log n), tested with `[1, 3, 5]`". Give it `[1, 3]` with `key = 3` and it hangs. Find all the bugs, name a test for each, then fix it.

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
1. The range doesn't shrink. With `lo = 0, hi = 1`, `mid = 0`, and `a[0] <= 3` keeps `lo` at 0 forever. Fix it by rounding up: `mid = (lo + hi + 1) >>> 1`. Or write a half-open `upperBound` (the first position greater than `key`) and subtract 1.
2. `(lo + hi) / 2` overflows on arrays from about a billion elements.
3. For an empty array, or one where every element is larger than `key`, it still returns 0. The caller reads that as "element 0 qualifies". It should return -1.

Tests: `[1, 3]` with key 3, `[]` with key 5, `[4, 6]` with key 1. Give the first one a time limit, since its bug is a hang. Add a test that compares with a sequential search on random arrays.
::::

### Exercise 2: Choose a data structure for price lookup by weight

A shipping price table has 2,000 tiers (0 g, 500 g, 1,000 g…). You need the price of the largest tier that doesn't exceed the parcel's weight, 5,000 times a second, and the table changes a few times a month. The AI offers three ways: (A) a `HashMap<Integer, Price>` by weight; (B) a sorted array with binary search; (C) `TreeMap.floorEntry`. Which do you choose?

::::deep[Solution 2]
(A) is out, because a `HashMap` can only look up exact keys. To use it you would have to know already that a 730 g parcel belongs to the 500 g tier, and that is the very thing being asked.

(B) and (C) are both correct and both O(log n). I would start with (C), because `floorEntry` is already there, it reads clearly, and 5,000 lookups a second over 2,000 tiers cost very little CPU. When the table changes, build a new `TreeMap` and swap a `volatile` reference, so reading threads need no lock.

Move to (B) if measurements show that this spot really takes time. An array sits in one piece in memory, so it is faster than a tree with the same Big-O.
::::

## Useful phrases for interviews

- "Since the array is sorted, we can **halve the search space** at every step, which gives us O(log n)."
- "**In terms of space**, the recursion depth is O(n), so for large inputs I'd convert it to a loop."
- "This has **overlapping subproblems**, so memoization takes it from exponential to linear."
- "I'd **watch out for integer overflow** here; the result doesn't fit in a long, so I'd use BigInteger or take it modulo."
- "The **base case** handles the empty range, and each call **strictly shrinks** the input, so it always terminates."
- "I'd **cap the recursion depth** or rewrite it with an explicit stack on the heap."
- "Binary search works on **any monotonic predicate**, not just on sorted arrays."
- "The naive version **recomputes the same subproblems**, which is why it's exponential."
