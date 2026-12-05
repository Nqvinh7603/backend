---
title: "Algorithm practice: recursion, sorting and turning recursion into loops"
description: "Why a recursive function that passes tests at n = 20 hangs a request at n = 50: reading complexity from a recurrence, memoization, replacing recursion with an ArrayDeque, choosing a sort by stability, and exercises reviewing AI-written recursion and sorting code."
date: 2026-11-17
area: dsa
level: junior
access: pro
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · **4. Recursion and sorting** · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart TD
  R["Recursive function"] --> Q{"Repeated subproblems?"}
  Q -->|yes| M["Memoization"]
  Q -->|no| D{"Depth driven by data?"}
  D -->|yes| L["Loop + ArrayDeque"]
  D -->|no| K["Keep the recursion"]
```

- Complexity of a recursive function: write the **recurrence** T(n), e.g. T(n) = T(n/2) + O(1) gives O(log n).
- What decides it is branches × size per branch: calling `pow(x, n/2)` twice turns O(log n) into O(n).
- Repeated subproblems call for **memoization**: Fibonacci drops from O(1.618ⁿ) to O(n).
- Data-driven depth calls for a loop + `ArrayDeque`: Java has no tail-call optimization, and raising `-Xss` is a band-aid.
- `List.sort` uses **stable** TimSort; one full comparator is safer than sorting in several passes.

**Read on if:** you're about to review a recursive function or sort an AI wrote, or a service just threw `StackOverflowError` on real data.
:::

::::sheet
### The sorting table to know
**Stable** means elements with equal keys keep their original order. Merge sort and heap sort are always O(n log n).

| Algorithm | Worst case | Stable |
| --- | --- | --- |
| Merge sort | O(n log n), O(n) extra | Yes |
| Quick sort | O(n²) | No |
| Heap sort | O(n log n), O(1) extra | No |

### Complexity of recursion
Write the **recurrence** T(n): time expressed in terms of itself on a smaller input. Memory includes the **stack**: `sum(n)` uses O(n).

| Recurrence | Example | Time |
| --- | --- | --- |
| T(n/2) + O(1) | fast power | O(log n) |
| 2T(n/2) + O(n) | merge sort | O(n log n) |
| T(n−1) + T(n−2) | naive Fibonacci | O(1.618ⁿ) |

### Memoization: remember subproblems
When subproblems repeat, store their results and exponential collapses to linear: naive `fib(30)` makes 2.7 million calls.

```java
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur; cur = next;
    }
    return prev; // O(n), O(1) memory
}
```

### When to remove recursion
Java does **not optimise tail calls**. If depth depends on data (category trees, nested comments), push the work onto an `ArrayDeque` on the heap.

```mermaid
flowchart TD
  R["Recursive function"] --> Q{"Subproblems repeat?"}
  Q -->|yes| M["Memoization"]
  Q -->|no| D{"Depth depends on data?"}
  D -->|yes| L["Loop + ArrayDeque"]
  D -->|no| K["Keep recursion"]
```

### Arrays.sort in Java
Two different algorithms, because equal primitives are indistinguishable while equal objects are not.

- `int[]`: **Dual-Pivot Quicksort**, fast, in place
- `Object[]`, `List.sort`: **TimSort**, stable, O(n) extra
- TimSort is near O(n) on nearly sorted data
- Non-transitive comparator: TimSort may throw an exception

### Remember
- Every recursive step must move toward the base case.
- Calling `pow(x, n/2)` twice loses O(log n), giving O(n).
- Memoize with an array or `get` then `put`, not `computeIfAbsent`.
- Graph traversal with a stack still needs a `visited` set.
### Interview points
- Memoization vs tabulation? → Top-down recursion versus bottom-up loop.
- Why do `int[]` and `Object[]` sort differently? → Objects need stability, so TimSort.
- Recursion hits StackOverflowError in production? → Rewrite as a loop with `ArrayDeque`.
### Common mistakes
- Raising `-Xss` to fix `StackOverflowError`: only a band-aid.
- Recursing inside `HashMap.computeIfAbsent`: throws `ConcurrentModificationException`.
- `long` overflows silently: `powerOfTwo(64)` returns 0.
::::

## 1. The problem

`ways(n) = ways(n - 1) + ways(n - 2)` passes its test with `n = 20` in 1 ms, about 22,000 calls. Production calls it with `n = 50`: over **40 billion** calls, and the request hangs for minutes. The loop version: 50 steps.

## 2. Key idea

A recursive function costs **the number of nodes in its call tree**. Each call also holds a **stack frame** until it returns, so memory is O(depth). For every recursive function, ask three things: what's the recurrence, do subproblems repeat, does the depth depend on the data.

| Recurrence | Example | Time | Stack depth |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | sum 1..n | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | fast power | O(log n) | O(log n) |
| T(n) = 2T(n / 2) + O(n) | merge sort | O(n log n) | O(log n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | naive Fibonacci | O(1.618ⁿ) | O(n) |

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Plain recursion | trees, divide and conquer, small known depth | simple linear problems |
| Memoization | subproblems repeat | `n` is large enough to overflow the stack |
| Loop + `ArrayDeque` | data-driven depth: category trees, nested comments | balanced trees a few dozen levels deep |
| `List.sort` (TimSort) | sorting objects that need **stability** (equal keys keep their order) | primitives: `Arrays.sort(int[])` is faster |

## 3. In Java

```java
static long fibMemo(int n, long[] memo) {     // O(n), each n computed once
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}

static int count(Category root) {             // not limited by -Xss
    Deque<Category> stack = new ArrayDeque<>(List.of(root));
    int total = 0;
    while (!stack.isEmpty()) {
        Category c = stack.pop();
        total++;
        c.children().forEach(stack::push);
    }
    return total;                             // a 100,000-level tree still works
}
```

Don't memoize with a recursive `HashMap.computeIfAbsent`: it throws `ConcurrentModificationException`. Other languages: Python defaults to a 1,000-frame limit; Node.js throws `RangeError: Maximum call stack size exceeded`.

## 4. Working with AI

**Hand to AI:** writing the recurrence, turning recursion into a loop, generating degenerate data (a single-branch tree 100,000 levels deep, an already sorted array).

**Check yourself in AI-written code:**

- [ ] There are tests for `n = 0`, negative `n`, empty input.
- [ ] No identical subcall is made twice; store it in a variable.
- [ ] If depth depends on user data, there's a loop version or a depth limit.
- [ ] `long` multiplication that can overflow uses `Math.multiplyExact` or `BigInteger`.

## 5. Exercises

### Exercise 1: Review a fast power function

The AI says "fast power, O(log n), tested `pow(2, 10) == 1024`". The test passes. Find two bugs, name tests that prove them, fix it.

```java
static long pow(long x, int n) {
    if (n == 0) return 1;
    if (n % 2 == 0) return pow(x, n / 2) * pow(x, n / 2);
    return x * pow(x, n / 2) * pow(x, n / 2);
}
```

::::deep[Solution 1]
- **Not O(log n):** each level calls `pow(x, n / 2)` twice, T(n) = 2T(n/2) + O(1), which is O(n). Counting calls for `n = 1024`: 4,095, versus 12 for the right version.
- **Silent overflow:** `pow(10, 19)` exceeds `Long.MAX_VALUE` and returns garbage. Test: `assertThrows(ArithmeticException.class, () -> pow(10, 19))`.
- Negative `n` returns a wrong value instead of failing.

```java
static long pow(long x, int n) {
    if (n < 0) throw new IllegalArgumentException("n < 0");
    if (n == 0) return 1;
    long half = pow(x, n / 2);
    long sq = Math.multiplyExact(half, half);
    return n % 2 == 0 ? sq : Math.multiplyExact(sq, x);
}
```
::::

### Exercise 2: Choose how to sort orders

Orders must be sorted by status, newest first within a status. The AI offers two versions, and both are correct today. Pick one, give the reason and the condition that would flip it.

```java
// (A) two passes
orders.sort(comparing(Order::createdAt).reversed());
orders.sort(comparing(Order::status));
// (B) one comparator
orders.sort(comparing(Order::status).thenComparing(Order::createdAt, reverseOrder()));
```

::::deep[Solution 2]
- (A) only works because TimSort is **stable**. The intent is spread over two lines, and nothing shows it depends on stability.
- Pick (B): one pass, intent in one place, correct with any algorithm.
- (A) breaks when the logic moves somewhere unstable: Go's `sort.Slice`, or SQL `ORDER BY status` without `created_at`.
- (A) makes sense when a user clicks column headers one after another in a UI.
::::

### Exercise 3: Read an incident

The post page returns 500 for exactly one post. Log: `StackOverflowError` with 1,024 lines of `at CommentRenderer.render(CommentRenderer.java:42)`. The post has a reply chain 12,000 levels deep from a bot replying to itself. Someone suggests `-Xss16m`. Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 3]
- `render` recurses by comment depth, and users decide the depth.
- `-Xss16m` only moves the limit: it applies to every thread, and a bot making 200,000 levels breaks it again.
- 15 minutes: cap render depth (past 50 levels show "continue thread"), block the bot account.
- Root fix: render with a loop and `ArrayDeque`; cap nesting depth on write; add a test with a 100,000-level single-branch tree.
::::

## Summary

- Write T(n) first, then state the complexity and stack depth.
- Calling `pow(x, n/2)` twice throws away the O(log n) advantage.
- Repeated subproblems: memoization; large `n`: a loop.
- Data-driven depth: a loop + `ArrayDeque`, not a bigger `-Xss`.
- `long` overflows silently: `Math.multiplyExact` or `BigInteger`.

Further reading: [Recursion and binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan).

## Useful phrases for interviews

- "Every recursive solution needs a base case and a step that makes the problem smaller."
- "Since the JVM doesn't do tail-call optimisation, I'd turn deep recursion into a loop with an explicit stack."
- "Let me write the recurrence first: one call on half the input plus constant work, so it's logarithmic."
- "The subproblems overlap, so memoization brings this down from exponential to linear."
- "I'd avoid computeIfAbsent for recursive memoization, because the mapping function would modify the map it's running in."
- "Remember the stack counts as memory: this recursion is O(n) space even though it allocates nothing."
- "After sorting, two pointers from both ends give me the alternating order in a single pass."
- "If the input comes from users or imports, I won't let its depth decide my stack depth."
