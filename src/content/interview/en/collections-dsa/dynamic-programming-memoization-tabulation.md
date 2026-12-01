---
title: "How do you recognise a dynamic programming problem, and how do memoization and tabulation differ?"
level: mid
access: pro
order: 580
subtopic: algorithms
tags: [dynamic-programming, recursion]
posts: [do-thi-va-quy-hoach-dong, bai-tap-de-quy-va-sap-xep, de-quy-va-tim-kiem-nhi-phan]
related: [recursion-base-case-stack-overflow, big-o-complexity]
---

## Short answer

A problem is **dynamic programming** (DP) when it has **overlapping subproblems** and **optimal substructure**. **Memoization** is top-down (recursion + cache); **tabulation** is bottom-up (fill a table, no recursion).

```mermaid
flowchart TD
  P["Problem"] --> Q{"Overlapping subproblems<br/>+ optimal substructure?"}
  Q -->|"No"| R["No DP needed"]
  Q -->|"Yes"| M["Memoization<br/>recursion + cache"]
  Q -->|"Yes"| T["Tabulation<br/>loop fills a table"]
  T --> O["Keep a few rows<br/>save memory"]
```

**3 points to say:**

1. DP = **overlapping subproblems** + **optimal substructure**; e.g. Fibonacci drops from **O(2ⁿ)** to **O(n)**.
2. **Memoization**: keep the recursion, cache by arguments; **tabulation**: fill a table from the smallest subproblem, no recursion.
3. Tabulation easily **cuts memory** to a few rows; if the table is too big keep **two rows** or use **Hirschberg/Myers**.

## 1. How do you recognize a DP problem?

- **Wording**: "count the ways", "min/max cost", "is it reachable" over sequences, strings, grids.
- **Two properties**: overlapping subproblems + optimal substructure.
- **Process**: define the state (what `dp[i][j]` means) → transition → base cases → evaluation order → memory optimization.

## 2. How does Fibonacci go from O(2ⁿ) to O(n)?

Plain recursion: T(n) = T(n−1) + T(n−2) + O(1), growing like φⁿ ≈ 1.618ⁿ; fib(50) needs tens of billions of calls.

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

## 3. How do memoization and tabulation differ?

| Criterion | Memoization | Tabulation |
|---|---|---|
| Direction | top-down | bottom-up |
| Subproblems computed | only those needed | all of them |
| Risk | stack overflow on deep recursion | you must work out the order |
| Memory optimization | hard | easy (keep the last few rows) |

## 4. What about two strings of 100,000 characters?

LCS/edit distance uses an m × n = 10¹⁰ table: tens of GB, not feasible.
- **Only the value**: keep two rows, O(min(m, n)) memory.
- **The path too** (a diff): Hirschberg (divide and conquer, O(m + n) memory), or Myers O((m + n)·D) like `git diff` when the strings are similar.

## Follow-up questions

- **Where does a backend use DP?** Optimal shipping cost, packing items (knapsack), text diffs, fuzzy string matching.
- **Greedy vs DP?** Greedy picks the local optimum and is only correct when the greedy-choice property can be proven.
- **Why doesn't fast exponentiation need memoization?** T(n) = T(n/2) + O(1) = O(log n): each step calls **one** subproblem, no overlap.
- **Trap:** "Memoization is always faster than plain recursion." Only with overlapping subproblems; for merge sort (no repeated subproblems) caching is useless.
