---
title: "How do you recognise a dynamic programming problem, and how do memoization and tabulation differ?"
level: mid
access: pro_only
order: 580
subtopic: algorithms
tier: extended
tags: [dynamic-programming, recursion]
posts: [do-thi-va-quy-hoach-dong, bai-tap-de-quy-va-sap-xep, de-quy-va-tim-kiem-nhi-phan]
related: [recursion-base-case-stack-overflow, big-o-complexity]
quiz:
  question: "Plain recursive Fibonacci `fib(n-1) + fib(n-2)` runs in O(2ⁿ). What does it become with a cache keyed by `n` (memoization)?"
  options:
    - "O(n): each `fib(k)` is computed once, overlapping subproblems are reused"
    - "Still O(2ⁿ), since every call still branches into two recursive calls"
    - "O(log n), since the cache halves the calls at each level"
    - "O(n²), since each cache lookup costs O(n)"
  answer: 0
  why: "Memoization turns overlapping subproblems into O(1) cache lookups, leaving only n distinct subproblems. The recursion still makes two calls, but the second one hits the cache at once."
  wrong:
    - "It still branches in two, but the second branch hits the cache and returns at once, so the call tree stops doubling."
    - "Every value from `fib(1)` to `fib(n)` must still be computed once, so it cannot take fewer than n steps."
    - "A cache lookup by `n` in an array or `HashMap` is O(1), with no scan over the entries."
---

## Short answer

Use **dynamic programming** (DP) when a problem has **repeating subproblems** and the big answer is **built from smaller answers**. **Memoization**: recursion + remembering results. **Tabulation**: a loop filling a table.

```mermaid
flowchart TD
  P["Problem"] --> Q{"Overlapping subproblems<br/>+ optimal substructure?"}
  Q -->|"No"| R["No DP needed"]
  Q -->|"Yes"| M["Memoization<br/>recursion + cache"]
  Q -->|"Yes"| T["Tabulation<br/>loop fills a table"]
  T --> O["Keep a few rows<br/>less memory"]
```

**3 points to say:**

1. Fibonacci goes from O(2ⁿ) to O(n).
2. Memoization solves subproblems on demand.
3. Tabulation has no recursion and saves memory easily.

## 1. Why is recursive Fibonacci slow?

Like asking for directions where everyone starts over from scratch: `fib(5)` calls `fib(3)` twice and `fib(2)` three times. Remember computed results and each `fib(k)` is computed once.

```java
long fib(int n, long[] memo) {          // memoization, O(n)
    if (n <= 1) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fib(n - 1, memo) + fib(n - 2, memo);
}
```

## 2. How do you write tabulation?

Compute from the smallest case up, keeping only the last two numbers, so memory is O(1).

```java
long a = 0, b = 1;
for (int i = 0; i < n; i++) { long t = a + b; a = b; b = t; }
return a;
```

## 3. Which to choose?

| Criterion | Memoization | Tabulation |
|---|---|---|
| Direction | top-down | bottom-up |
| Risk | stack overflow on deep recursion | you set the order yourself |
| Saving memory | hard | easy, keep a few rows |

## Follow-up questions

- **How do you spot a DP problem?** It asks for "number of ways" or "min/max" and subproblems repeat.
- **The table is too big?** Keep only the last two rows instead of the whole table.
- **Trap:** "Memoization is still O(2ⁿ) because it still branches twice." The second branch hits the cache at once, so it's O(n).
