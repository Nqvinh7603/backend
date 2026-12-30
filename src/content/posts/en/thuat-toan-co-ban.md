---
title: "Basic algorithms: Big-O and the three O(n²) sorts"
description: "A reconciliation job takes 1 second on staging, and 3 hours in production with 100 times the data. Count the comparisons to understand Big-O, replace two nested loops with a HashMap, then see how the three basic sorting algorithms differ."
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
Big-O tells you how fast the amount of work grows as the data grows. Two nested loops over the same data are O(n²), so twice the data takes four times as long, and a `HashMap` built in advance usually gets rid of them. At work you call `List.sort`; the three sorts at the end are there to understand, and to answer interview questions.
:::

::::sheet
### Big-O counts steps by input size
**Big-O** tells you how fast the number of steps grows with the input `n`. Drop constants and keep only the fastest-growing term.

- `3n + 5` becomes O(n)
- `n² + 100n + 7` becomes O(n²)
- Space complexity usually counts only **auxiliary space**
- Merge sort needs O(n) extra memory, insertion sort O(1)

### Reading Big-O from loops in code
Loops in sequence add up and nested loops multiply. A loop with a fixed count is constant, and halving each step is O(log n).

| Code shape | Result |
| --- | --- |
| Two nested loops of `n` | O(n²) |
| Inner loop always 20 times | O(n) |
| Drop half each step | O(log n) |

### Estimating Big-O by doubling the data
Run with `n`, then with `2n`, and compare the times. Java does about 10⁸ simple operations per second, so O(n²) with `n = 10⁶` takes nearly 3 hours.

| Big-O | When `n` doubles |
| --- | --- |
| O(log n) | one more step |
| O(n) | doubles |
| O(n²) | quadruples |

### Comparing insertion, bubble and selection sort
All three are O(n²). They differ in best case, number of swaps and being **stable**, meaning equal keys keep their order.

```mermaid
flowchart TD
  I["Insertion: insert into sorted prefix"] --> I2["Stable, best O(n)"]
  B["Bubble: swap adjacent pairs"] --> B2["Stable, most swaps"]
  S["Selection: pick the smallest"] --> S2["Not stable, at most n-1 swaps"]
```

### When to use insertion sort
Insertion sort is close to O(n) on nearly sorted data. The JDK uses it for short runs of a few dozen elements.

- Insertion sort suits small or nearly sorted arrays
- Selection sort only fits when writes are very expensive
- Bubble sort is almost never worth using
- At work, call `List.sort` or `Arrays.sort`

### Remember
- O(n log n) is fine at `n = 10⁶`, while O(n²) works up to about `10⁴`.
- The base of the log doesn't matter in Big-O.
- `1 + 2 + ... + n = n(n+1)/2` is still O(n²).
- `ArrayList.add` is O(1) amortized despite resizing.
### Interview points
- Why does Big-O drop constants? → Only the growth rate matters for large `n`.
- Why isn't selection sort stable? → Long swaps can jump over equal elements.
- Why do libraries still use insertion sort? → It has little overhead on short runs.
### Common mistakes
- Comparing with `a[i]` instead of `a[min]` in selection sort, which sorts `[3, 1, 2]` wrong.
- Timing one run on one machine and concluding the complexity.
- Answering "space complexity" without saying whether input counts.
::::

A reconciliation job compares every transaction in the system with the bank statement. On staging each side has 10,000 rows and the job takes 1 second. In production each side has 1 million. With 100 times the data you would guess under two minutes, but it takes about 3 hours.

## Counting comparisons to work out Big-O

**Two nested loops over data of the same size are O(n²): 100 times the data means 10,000 times the work.**

```java
for (Txn t : txns)
    for (BankLine b : lines)
        if (b.ref().equals(t.ref())) match(t, b);
```

Java does roughly 100 million simple operations per second. 1 million times 1 million is 1,000 billion comparisons, which gives 10,000 seconds, nearly 3 hours. You can do this division before writing any code.

| Big-O | n = 1,000 | n = 1 million | 1 million rows take |
| --- | --- | --- | --- |
| O(log n) | ~10 | ~20 | no time |
| O(n) | 1,000 | 1 million | 0.01 seconds |
| O(n log n) | ~10,000 | ~20 million | 0.2 seconds |
| O(n²) | 1 million | 1,000 billion | about 3 hours |

Big-O throws away constants, so `3n + 5` is just O(n), because it only cares how the work grows when n gets large. When n is only a few dozen, write whatever is easiest to read.

## Reading Big-O from loops and list.contains()

**Loops in a row add up, nested loops multiply, and `list.contains()` is a loop too.**

| In the code | Big-O |
| --- | --- |
| Two loops one after the other | n + n, still O(n) |
| A loop inside another loop | O(n²) |
| Each step throws away half, like opening a dictionary in the middle | O(log n), 20 openings for a million words |
| `contains`, `indexOf`, `removeAll` in a loop | O(n²), because inside they go through the whole list |

AI-written code does the last one a lot, so in review, look for a `contains` in the body of a loop first.

## Replacing nested loops with a HashMap

**Build a `HashMap` first and look up by reference, and the job goes from 3 hours to under 1 second, at the cost of memory for the table.**

```java
Map<String, BankLine> byRef = new HashMap<>(lines.size() * 2);
for (BankLine b : lines) byRef.put(b.ref(), b);
for (Txn t : txns) {
    BankLine b = byRef.get(t.ref());
    if (b != null) match(t, b);
}
// 1 million on each side: 1,000 billion operations become about 2 million, under 1 second
```

Given a key, a `HashMap` finds the value in about one step, so you go through each side only once.

If two statement rows share a reference, the table keeps only the later one, while the old version matched both. If your data can have duplicates, let each key hold a list.

## Estimating Big-O by doubling the data

**Without the code in front of you, run the job with some amount of data, then with twice as much, and compare the times.**

```mermaid
flowchart LR
  D["n doubles"] --> L["O(log n): one more step"]
  D --> N["O(n): doubles"]
  D --> Q["O(n²): quadruples"]
```

## Comparing insertion sort, selection sort and bubble sort

**At work you call `list.sort` or `Arrays.sort`, which run in O(n log n). If you must choose one of these three, choose insertion sort.**

| | How it works, like sorting playing cards | What to know | Stable |
| --- | --- | --- | --- |
| Insertion | Slides each card into its place among the sorted ones on the left | Close to O(n) when nearly sorted. `Arrays.sort` uses it for short stretches | Yes |
| Selection | Finds the smallest card, swaps it with the first, repeats with the rest | Fewest swaps, but always looks through everything | No |
| Bubble | Swaps neighbours in the wrong order until there are none | Most swaps, hardly ever a reason to use it | Yes |

Stable means that if two orders have the same price and A comes before B, A still comes first after sorting by price. Selection swaps two cards that are far apart, so it can move A behind B.

## Exercises

### Exercise 1: Find the bug in an AI-written selection sort

An AI writes the method below and notes "selection sort, stable, tested with `[5, 4, 3, 2, 1]`". That test really does pass. Find the bug, think of a test that fails, then fix it.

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

::::deep[Solution to Exercise 1]
It compares with `a[i]` when it should compare with `a[min]`. So `min` ends up as the last position holding something smaller than `a[i]`, which may not be the smallest. `[5, 4, 3, 2, 1]` comes out right by luck, and `[3, 1, 2]` gives `[2, 1, 3]`.

A better test: create 1,000 random arrays, sort them with this method, and compare with a copy that went through `Arrays.sort`. Keep `[3, 1, 2]` as its own case because it is easy to read. The fix is `if (a[j] < a[min]) min = j;`.

The description is wrong too: selection sort isn't stable. Call the two 2s 2a and 2b, and `[2a, 2b, 1]` becomes `[1, 2b, 2a]`.
::::

### Exercise 2: Work out a job's Big-O from its run times

A nightly report job takes 12 seconds for 100,000 rows and 48 seconds for 200,000. This week there are 400,000 rows and the job is cut off at its 180-second limit; run by hand without the limit, it takes 190 seconds. One CPU core is at 100%. A profiler, a tool that measures where time goes, shows 90% of it in `ArrayList.indexOf`, inside `ReportService.dedupe`. What do those numbers tell you? Say what you do for tonight's run and what the real fix is.

::::deep[Solution to Exercise 2]
12, 48, 190: the data doubles and the time goes up four times, so this is O(n²). `dedupe` removes duplicate rows by calling `indexOf` in a loop, searching the whole list again each time.

For tonight, raise the time limit or split the job by day so that it gets through. Write down that the next doubling will take about 13 minutes, so nobody takes the higher limit for a fix.

The real fix is a `LinkedHashSet`, which drops duplicates and keeps the order, and makes the whole loop O(n). Add a test with 400,000 rows.
::::

## Useful phrases for interviews

- "Let me **start with the brute force**, which is O(n²), and then see where we're doing repeated work."
- "The **bottleneck** here is the sort; everything after it is linear."
- "**Asymptotically** they're the same, but this one has much better constant factors."
- "A quick **back-of-the-envelope** check: 10⁶ squared is 10¹² operations, which is way too slow."
- "If the input **doubles**, a quadratic algorithm takes **four times** as long, so this won't scale."
- "Insertion sort is my pick among the three: it's **stable**, **in-place**, and nearly linear on almost-sorted data."
- "Amortized cost is **averaged over a sequence of operations**, not over random inputs."
- "Selection sort **isn't stable** because the long-distance swap can jump an element over an equal one."
