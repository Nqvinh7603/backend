---
title: "Basic algorithms: Big-O and the three O(n²) sorts"
description: "Why code that runs in 1 second on staging takes 3 hours in production: reading Big-O by intuition, the doubling test, the 10⁸-operations-per-second estimate, the three O(n²) sorts, and how to review the complexity of AI-written code."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [big-o, time-complexity, insertion-sort, bubble-sort, selection-sort, stable-sort]
---

> **Basic algorithms** series: **1. Big-O and O(n²) sorts** · [2. Recursion and binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan) · [3. Merge sort and quicksort](/en/posts/thuat-toan-co-ban-phan-2)

:::summary
```mermaid
flowchart LR
  D["n doubles"] --> L["O(log n): one more step"]
  D --> N["O(n): doubles"]
  D --> Q["O(n²): quadruples"]
```

- **Big-O** answers "how fast does cost grow with data", not "how many seconds does it take".
- Reading it from code: sequential loops **add**, nested loops **multiply**, halving each step is O(log n).
- **The doubling test**: if `n` doubles and time quadruples, there's almost certainly an O(n²) nested loop.
- Quick estimate: Java does about **10⁸ simple operations per second**; O(n²) at `n = 10⁶` takes about 3 hours.
- The three O(n²) sorts are now only for understanding stability and the insertion sort inside the JDK; real code calls `Arrays.sort` or `List.sort`.

**Read on if:** you are about to review AI-written code that loops over large data.
:::

::::sheet
### What Big-O measures
Complexity counts **steps** as the input `n` grows, not seconds. **Big-O** is an upper bound: drop constants, keep only the fastest-growing term.

- `3n + 5` becomes O(n)
- `n² + 100n + 7` becomes O(n²)
- Space usually means **auxiliary space** (extra memory)
- Merge sort needs O(n) extra, insertion sort O(1)

### Reading Big-O from code
Sequential blocks **add**, nested blocks **multiply**, a loop with a fixed count is constant, halving each step is O(log n).

| Code shape | Result |
| --- | --- |
| Two nested loops of `n` | O(n²) |
| Inner loop always 20 times | O(n) |
| Drop half each step | O(log n) |

### The doubling test
Ask "if `n` doubles, how much does the cost grow". Java does about **10⁸ simple operations** per second: O(n²) with `n = 10⁶` takes around 3 hours.

| Big-O | When `n` doubles |
| --- | --- |
| O(log n) | one more step |
| O(n) | doubles |
| O(n²) | quadruples |

### Three O(n²) sorts
All three are O(n²); they differ in best case, being **stable** (equal keys keep their order) and number of swaps.

```mermaid
flowchart TD
  I["Insertion: insert into sorted prefix"] --> I2["Stable, best O(n)"]
  B["Bubble: swap adjacent pairs"] --> B2["Stable, most swaps"]
  S["Selection: pick the smallest"] --> S2["Not stable, at most n-1 swaps"]
```

### Which one to pick
If you must pick, pick **insertion sort**: near O(n) on nearly sorted data, which is why the JDK uses it for short runs of a few dozen elements.

- Insertion: default, online, small arrays
- Selection: only when writes are very expensive
- Bubble: almost never
- In practice: use `Arrays.sort`

### Remember
- O(n log n) is fine at `n = 10⁶`; O(n²) up to about `10⁴`.
- The log base doesn't matter in Big-O.
- `1 + 2 + ... + n = n(n+1)/2`, still O(n²).
- `ArrayList.add` is O(1) amortized despite resizing.
### Interview points
- Why drop constants? → Only the growth rate matters for large `n`.
- Why isn't selection sort stable? → Long-distance swaps jump over equal elements.
- Why do libraries still use insertion sort? → Little overhead on short runs, near O(n).
### Common mistakes
- Selection sort comparing to `a[i]` instead of `a[min]`: `[3, 1, 2]` sorts wrong.
- Timing on one machine and concluding the complexity.
- Answering "space complexity" without saying whether input counts.
::::

## 1. The problem

A job reconciling 10,000 transactions against 10,000 bank statement lines takes 1 second on staging. Production has 1 million on each side: 100× the data, but the job runs about **3 hours**, 10,000× longer. The code isn't wrong; it just has two nested loops.

## 2. Key idea

Big-O is asking "how much harder does the kitchen work with more guests", not "how long does one dish take". It drops constants and keeps the fastest-growing term: `3n + 5` is O(n), `n² + 100n` is O(n²). 

| Big-O | `n = 10³` | `n = 10⁶` | At `10⁸` ops/s |
| --- | --- | --- | --- |
| O(log n) | ~10 | ~20 | instant |
| O(n) | 10³ | 10⁶ | 0.01 s |
| O(n log n) | ~10⁴ | ~2·10⁷ | 0.2 s |
| O(n²) | 10⁶ | 10¹² | about 3 hours |

### 2.1 Three questions before writing

1. What is the real `n` in production, and in a year?
2. Which loop runs inside which? Including **hidden loops**: `list.contains`, `indexOf`, `removeAll` are all O(n).
3. Can the inner question be answered faster: `HashSet`/`HashMap` in O(1), or sort and scan?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Estimating with Big-O | choosing an approach, `n` of 10⁴ and up | `n` is always under 100: constants and cache decide |
| The doubling test | you suspect a job slows down with data | you only have one measurement |

### 2.2 What do the O(n²) sorts still teach?

- **Insertion sort**: best case O(n) when nearly sorted, stable; the JDK still uses it for small ranges inside `Arrays.sort`.
- **Selection sort**: fewest swaps but **not stable**.
- **Amortized**: `ArrayList.add` is O(1) on average despite occasional resizes. When asked about "space complexity", say you mean auxiliary space (extra memory, excluding input).

## 3. In Java

The most common O(n²) fix: build a `HashMap` before the loop, turning `n × n` into `n + n`.

```java
// O(n·m): for each transaction, rescan every statement line
for (Txn t : txns)
    for (BankLine b : lines)
        if (b.ref().equals(t.ref())) match(t, b);

// O(n + m): build the map once, each lookup O(1)
Map<String, BankLine> byRef = new HashMap<>(lines.size() * 2);
for (BankLine b : lines) byRef.put(b.ref(), b);
for (Txn t : txns) {
    BankLine b = byRef.get(t.ref());
    if (b != null) match(t, b);
}
// 1 million each: ~10¹² ops become ~2·10⁶; 3 hours become under a second
```

Other languages: Go `map[string]BankLine`, C# `Dictionary`, Node.js `Map`; in SQL, index the join column.

## 4. Working with AI

**Give the AI:** turning nested loops into `HashMap`/`HashSet`, generating 10⁵–10⁶-element test data, JMH benchmarks at `n` and `2n`.

**Check in AI-written code:**

- [ ] No `List` `contains`, `indexOf` or `remove(Object)` inside a loop over the same data.
- [ ] Each nested loop notes its maximum `n`; the product stays under 10⁸.
- [ ] No database queries or HTTP calls inside loops (N+1).
- [ ] At least one test or benchmark runs at production data size.

## 5. Exercises

### Exercise 1: An AI-written selection sort

The AI wrote this, described as "selection sort, stable, tested with `[5, 4, 3, 2, 1]`". That test passes.

```java
static void sortFewWrites(int[] a) {
    for (int i = 0; i < a.length - 1; i++) {
        int min = i;
        for (int j = i + 1; j < a.length; j++)
            if (a[j] < a[i]) min = j;
        int tmp = a[i]; a[i] = a[min]; a[min] = tmp;
    }
}
```

Find the bug, name a test that proves it, fix it.

::::deep[Solution to Exercise 1]
- **Main bug**: it compares with `a[i]` instead of `a[min]`, so `min` is the **last** position smaller than `a[i]`, not the smallest. `[5, 4, 3, 2, 1]` happens to work; `[3, 1, 2]` gives `[2, 1, 3]`.
- **Test**: 1,000 random arrays compared against a copy run through `Arrays.sort`; plus the `[3, 1, 2]` case.
- **Fix**: `if (a[j] < a[min]) min = j;`.
- **Bug in the description**: selection sort isn't stable (`[2a, 2b, 1]` becomes `[1, 2b, 2a]`). If stability matters, use insertion sort.
::::

### Exercise 2: Diagnosing from numbers

A nightly report job: 100,000 rows take 12 s, 200,000 take 48 s, this week 400,000 take 190 s and time out at 180 s. One core at 100% CPU. The profiler shows 90% of time in `ArrayList.indexOf` within `ReportService.dedupe`. Diagnose, the 15-minute action, the root fix.

::::deep[Solution to Exercise 2]
- **Diagnosis**: data doubles, time quadruples (12 → 48 → 190): O(n²). `dedupe` calls `indexOf` on an `ArrayList` inside a loop.
- **15 minutes**: raise the timeout or split the job by day to get through tonight; note that 800,000 rows would take about 13 minutes.
- **Root fix**: a `LinkedHashSet` (dedupes, keeps order); the whole loop becomes O(n). Add a 400,000-row benchmark to CI.
::::

## Summary

- Sequential loops add, nested loops multiply, halving is O(log n).
- Estimate: real `n` × Big-O ÷ 10⁸ ops/s.
- Data doubles, time quadruples: O(n²).
- Fix nested loops with a prebuilt `HashMap`, or sort and scan.
- Real code calls `Arrays.sort`/`List.sort`, not a hand-written O(n²) sort.

Read more: [Data structures](/en/posts/cau-truc-du-lieu).

## Useful phrases for interviews

- "Let me **start with the brute force**, which is O(n²), and then see where we're doing repeated work."
- "The **bottleneck** here is the sort; everything after it is linear."
- "**Asymptotically** they're the same, but this one has much better constant factors."
- "A quick **back-of-the-envelope** check: 10⁶ squared is 10¹² operations, which is way too slow."
- "If the input **doubles**, a quadratic algorithm takes **four times** as long, so this won't scale."
- "Insertion sort is my pick among the three: it's **stable**, **in-place**, and nearly linear on almost-sorted data."
- "Amortized cost is **averaged over a sequence of operations**, not over random inputs."
- "Selection sort **isn't stable** because the long-distance swap can jump an element over an equal one."
