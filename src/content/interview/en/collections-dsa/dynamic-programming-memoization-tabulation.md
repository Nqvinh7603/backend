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

Use dynamic programming (DP) when subproblems repeat and the big answer can be built from smaller ones. Memoization is recursion that remembers results; tabulation is a loop that fills a table.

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

## 1. Plain recursive `fib(5)` computes `fib(2)` three times

Draw the call tree of `fib(5)` and you count 15 calls for only six distinct values, `fib(0)` to `fib(5)`. `fib(3)` is computed twice and `fib(2)` three times, and that repeated work grows exponentially with n.

Memoization stores each result in the `memo` array. The next time `fib(3)` is needed it is an O(1) array read, so the whole problem drops to O(n).

```java
long fib(int n, long[] memo) {          // memoization, O(n)
    if (n <= 1) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fib(n - 1, memo) + fib(n - 2, memo);
}
```

## 2. Tabulation only has to keep the last two numbers

`fib(n)` depends on the two values right before it, so working from the bottom up needs no array at all. Memory goes down to O(1).

```java
long a = 0, b = 1;
for (int i = 0; i < n; i++) { long t = a + b; a = b; b = t; }
return a;
```

Prefer this for large n, because memoization recurses n levels deep and can hit `StackOverflowError`. Memoization is handier when the fill order is hard to work out.

## 3. Coin change shows both signs of a DP problem

The task asks for the fewest coins that make 11, using coins of 1, 2 and 5. Take a 5 and the same problem remains for 6, so the big answer is built from a smaller one. Other choices lead to 6 as well, so subproblems repeat. When a task asks for "the fewest", "the most" or "how many ways", check for those two things.

## Follow-up questions

- **What if subproblems don't repeat?** Divide and conquer is enough, as in merge sort; a cache buys nothing.
- **What if the table is too big?** If each row depends only on the previous one, keep the last two rows.
- **Trap:** The code still makes two recursive calls, but that doesn't leave memoization at O(2ⁿ). The second call reads the cache and returns at once.
