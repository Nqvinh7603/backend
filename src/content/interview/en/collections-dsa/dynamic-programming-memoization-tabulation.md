---
title: "How do you recognise a dynamic programming problem, and how do memoization and tabulation differ?"
level: mid
access: pro
order: 190
tags: [dynamic-programming, recursion]
posts: [do-thi-va-quy-hoach-dong, bai-tap-de-quy-va-sap-xep, de-quy-va-tim-kiem-nhi-phan]
related: [recursion-base-case-stack-overflow, big-o-complexity]
---

## Short answer

A problem is dynamic programming when it has two properties: **overlapping subproblems** (the same subproblem is computed many times) and **optimal substructure** (the best solution is built from the best solutions of subproblems). Memoization is top-down: keep the recursion and cache results by argument. Tabulation is bottom-up: fill a table from the smallest subproblems up, no recursion, and memory is easy to optimize.

## Deep dive

### Fibonacci: from O(2ⁿ) to O(n)

Naive Fibonacci has the recurrence T(n) = T(n−1) + T(n−2) + O(1), which grows like φⁿ ≈ 1.618ⁿ — fib(50) needs tens of billions of calls. Compare fast exponentiation: T(n) = T(n/2) + O(1) = O(log n), because each step calls **one** subproblem of half the size.

```java
long fibMemo(int n, long[] memo) {            // top-down
    if (n <= 1) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}
long fibTab(int n) {                          // bottom-up, O(1) memory
    long a = 0, b = 1;
    for (int i = 0; i < n; i++) { long t = a + b; a = b; b = t; }
    return a;
}
```

| | Memoization | Tabulation |
|---|---|---|
| Direction | top-down | bottom-up |
| Subproblems computed | only those needed | all of them |
| Risk | stack overflow when deep | you must work out the order |
| Memory optimization | hard | easy (keep the last few rows) |

### The process

Define the state (what `dp[i][j]` means) → transition → base case → evaluation order → memory optimization. Telltale phrasing: "count the ways", "min/max cost", "is it reachable" over sequences, strings, grids.

### Two 100,000-character strings

LCS/edit distance with an m × n table is 10¹⁰ cells: tens of GB, not feasible. If you only need the **value**, keep two rows: O(min(m, n)) memory. If you need the **alignment** (a diff), use Hirschberg (divide and conquer, O(m + n) memory) or Myers' O((m + n)·D) algorithm, as `git diff` does when the strings are similar.

## Tips & follow-ups

- Backend examples: optimal shipping cost, packing parcels (knapsack), text diff, fuzzy string matching.
- Follow-up: greedy vs DP? Greedy takes the local optimum and is only correct when you can prove the greedy-choice property.
- **Common misconception:** memoization always beats plain recursion. It only helps when subproblems overlap; for merge sort (disjoint subproblems) a cache is useless.
